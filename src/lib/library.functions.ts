import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import {
  LEVEL_BLOCK,
  generateQuranQuestionBank,
  levelOfSortOrder,
  questionIdentity,
  type SurahData,
} from "./quran-question-bank";
import {
  SECTION_VALUES,
  decodeQuestionSource,
  encodeQuestionSource,
  type QuestionSection,
} from "./question-meta";
import {
  BANK_QUIZZES,
  SECTION_QUIZ,
  curatedQuestionBank,
  type BankQuizKey,
} from "./curated-question-bank";

const MAX_QUIZ_QUESTIONS = 2000;

function publicClient() {
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  return createClient<Database>(import.meta.env["VITE_SUPABASE_URL"], key, {
    auth: { persistSession: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

type PendingAttemptState = {
  participantName: string;
  questionIds: string[];
  answers: (number | null)[];
};

function toBase64Url(value: Uint8Array) {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - (normalized.length % 4)) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
function encodePendingAttempt(state: PendingAttemptState) {
  return `__quiz_pending__:${toBase64Url(new TextEncoder().encode(JSON.stringify(state)))}`;
}
function decodePendingAttempt(value: string): PendingAttemptState {
  if (!value.startsWith("__quiz_pending__:")) throw new Error("Invalid pending attempt");
  const json = new TextDecoder().decode(fromBase64Url(value.slice("__quiz_pending__:".length)));
  const state = JSON.parse(json) as PendingAttemptState;
  if (
    typeof state.participantName !== "string" ||
    state.participantName.trim().length < 2 ||
    state.participantName.length > 40 ||
    !Array.isArray(state.questionIds) ||
    state.questionIds.length < 1 ||
    state.questionIds.length > MAX_QUIZ_QUESTIONS ||
    new Set(state.questionIds).size !== state.questionIds.length ||
    !Array.isArray(state.answers) ||
    state.answers.length !== state.questionIds.length ||
    state.answers.some((answer) =>
      answer !== null && (!Number.isInteger(answer) || answer < 0 || answer > 3)
    )
  ) {
    throw new Error("Invalid pending attempt state");
  }
  return state;
}

type AdminContext = {
  supabase: ReturnType<typeof publicClient>;
  userId: string;
  claims: { email?: unknown };
};

/**
 * One admin check for the whole site.
 * - The `admin` role in public.user_roles is required (checked in the database by has_role).
 *   Nobody can grant that role from the site: user_roles has no insert/update policy.
 * - If the ADMIN_EMAIL secret is set, the signed-in email must also match it.
 */
async function adminAccess(context: AdminContext) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error) return "error" as const;
  if (data !== true) return "missing_role" as const;
  const allowedEmail = process.env["ADMIN_EMAIL"]?.trim().toLowerCase();
  const signedInEmail = String(context.claims.email ?? "").trim().toLowerCase();
  if (allowedEmail && signedInEmail !== allowedEmail) return "email_mismatch" as const;
  return "admin" as const;
}

async function requireAdmin(context: AdminContext) {
  if ((await adminAccess(context)) !== "admin") throw new Error("هذا الحساب لا يملك صلاحية إدارة الموقع.");
}

export const getAdminStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({}))
  .handler(async ({ context }) => {
    try {
      return (await adminAccess(context)) === "admin";
    } catch {
      return false;
    }
  });

/** Detailed result for the login page, without revealing the configured admin email. */
export const getAdminAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({}))
  .handler(async ({ context }) => {
    try {
      return await adminAccess(context);
    } catch {
      return "error" as const;
    }
  });

export const getLibrary = createServerFn({ method: "GET" }).handler(async () => {
  // Content tables are no longer directly readable; this bounded function is the public view.
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const [categories, quizzes, settings] = await Promise.all([
    db.from("categories").select("*").order("sort_order").limit(100),
    db.from("quizzes").select("*").order("created_at", { ascending: false }).limit(100),
    db.from("site_settings").select("key,value").limit(200),
  ]);
  if (categories.error || quizzes.error) throw new Error("تعذّر تحميل المكتبة");
  const posts: Database["public"]["Tables"]["posts"]["Row"][] = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await db
      .from("posts")
      .select("*")
      .neq("kind", "video_hidden")
      .order("created_at", { ascending: false })
      .range(offset, offset + 999);
    if (page.error) throw new Error("تعذّر تحميل الموضوعات والفيديوهات");
    posts.push(...(page.data ?? []));
    if (!page.data || page.data.length < 1000) break;
  }
  return {
    categories: categories.data ?? [],
    posts,
    quizzes: quizzes.data ?? [],
    /**
     * Public site settings edited from the admin dashboard: site texts (site_text_*) and the
     * admission page (admission_*). Empty value = the built-in default.
     */
    siteTexts: Object.fromEntries(
      (settings.error ? [] : (settings.data ?? []))
        .filter((row) => row.key.startsWith("site_text_") || row.key.startsWith("admission_"))
        .map((row) => [row.key, row.value]),
    ) as Record<string, string>,
  };
});

/**
 * Full video catalogue for the one authorized administrator.
 * Hidden records are deliberately never returned by the public getLibrary function.
 */
export const getAdminVideoLibrary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({}))
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [categories, quizzes] = await Promise.all([
      supabaseAdmin.from("categories").select("*").order("sort_order").limit(100),
      supabaseAdmin.from("quizzes").select("*").order("created_at", { ascending: false }).limit(100),
    ]);
    if (categories.error || quizzes.error) throw new Error("تعذّر تحميل بيانات إدارة الفيديوهات");
    const posts: Database["public"]["Tables"]["posts"]["Row"][] = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await supabaseAdmin
        .from("posts")
        .select("*")
        .order("created_at", { ascending: false })
        .range(offset, offset + 999);
      if (page.error) throw new Error("تعذّر تحميل مكتبة الفيديوهات");
      posts.push(...(page.data ?? []));
      if (!page.data || page.data.length < 1000) break;
    }
    return { categories: categories.data ?? [], posts, quizzes: quizzes.data ?? [] };
  });


export const getQuran = createServerFn({ method: "GET" })
  .inputValidator(z.number().int().min(1).max(114))
  .handler(async ({ data }) => {
    const db = publicClient();
    const [surahs, surah] = await Promise.all([
      db.from("quran_surahs").select("id,name,total_verses,type").order("id").limit(114),
      db.from("quran_surahs").select("*").eq("id", data).single(),
    ]);
    if (surah.error) throw new Error("تعذّر تحميل السورة");
    return { surahs: surahs.data ?? [], surah: surah.data };
  });

export const searchQuran = createServerFn({ method: "GET" })
  .inputValidator(z.string().min(2).max(120))
  .handler(async ({ data }) => {
    const result = await publicClient().rpc("search_quran", { search_text: data });
    if (result.error) throw new Error("تعذّر البحث في القرآن");
    return result.data;
  });

export const getTafsir = createServerFn({ method: "GET" })
  .inputValidator(z.number().int().min(1).max(114))
  .handler(async ({ data }) => {
    const response = await fetch(`https://api.alquran.cloud/v1/surah/${data}/ar.muyassar`);
    if (!response.ok) throw new Error("تعذّر تحميل التفسير");
    const result = (await response.json()) as {
      data: { ayahs: { numberInSurah: number; text: string }[] };
    };
    return result.data.ayahs;
  });

export const getQuizInfo = createServerFn({ method: "GET" })
  .inputValidator(z.string().uuid())
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: quiz, error: quizError } = await supabaseAdmin
      .from("quizzes")
      .select("id,title,description,level,category_slug")
      .eq("id", data)
      .maybeSingle();
    if (quizError) throw new Error("تعذّر تحميل بيانات المسابقة");
    let questionCount = 0;
    const levelCounts: Record<"0" | "1" | "2" | "3" | "4", number> = { "0": 0, "1": 0, "2": 0, "3": 0, "4": 0 };
    for (let offset = 0; ; offset += 1000) {
      const page = await supabaseAdmin
        .from("quiz_questions")
        .select("id,options,correct_index,sort_order")
        .eq("quiz_id", data)
        .range(offset, offset + 999);
      if (page.error) throw new Error("تعذّر تحميل عدد الأسئلة");
      const valid = (page.data ?? []).filter(
        (question) =>
          Array.isArray(question.options) &&
          question.options.length === 4 &&
          question.correct_index >= 0 &&
          question.correct_index < 4,
      );
      questionCount += valid.length;
      for (const question of valid) {
        const level = levelOfSortOrder(question.sort_order);
        if (level) levelCounts[String(level) as "1" | "2" | "3" | "4"] += 1;
        else levelCounts["0"] += 1;
      }
      if (!page.data || page.data.length < 1000) break;
    }
    return { quiz, questionCount, levelCounts };
  });

export const startQuiz = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      quizId: z.string().uuid(),
      count: z.number().int().min(1).max(MAX_QUIZ_QUESTIONS),
      /** 0 = كل المستويات، 1 سهل، 2 متوسط، 3 صعب، 4 تحدٍّ */
      level: z.number().int().min(0).max(4).default(0),
      name: z.string().trim().min(2).max(40),
    }),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Attempts are owned by the verified signed-in account; guests get a fresh server-made id.
    const { verifiedUserId } = await import("./request-user.server");
    const participantId = (await verifiedUserId()) ?? crypto.randomUUID();
    const bank: {
      id: string;
      prompt: string;
      options: string[];
      correct_index: number;
      source: string;
      sort_order: number;
    }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await supabaseAdmin
        .from("quiz_questions")
        .select("id,prompt,options,correct_index,source,sort_order")
        .eq("quiz_id", data.quizId)
        .order("sort_order")
        .range(offset, offset + 999);
      if (page.error) throw new Error("تعذّر تحميل بنك الأسئلة من قاعدة البيانات.");
      for (const question of page.data ?? []) {
        if (
          !Array.isArray(question.options) ||
          question.options.length !== 4 ||
          question.correct_index < 0 ||
          question.correct_index > 3
        ) continue;
        if (data.level && levelOfSortOrder(question.sort_order) !== data.level) continue;
        bank.push({
          id: question.id,
          prompt: question.prompt,
          options: question.options.map(String),
          correct_index: question.correct_index,
          source: question.source,
          sort_order: question.sort_order,
        });
      }
      if (!page.data || page.data.length < 1000) break;
    }

    if (bank.length < data.count) {
      return {
        questions: [],
        totalAvailable: bank.length,
        requestedCount: data.count,
        sessionToken: "",
      };
    }

    const shuffled = [...bank];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const randomValue = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
      const j = randomValue % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    const selected = shuffled.slice(0, data.count);
    const sessionId = crypto.randomUUID();
    const pendingState: PendingAttemptState = {
      participantName: data.name,
      questionIds: selected.map((question) => question.id),
      answers: Array.from({ length: data.count }, () => null),
    };

    // The attempt row is the canonical, durable server-side quiz session.
    // The browser receives only an unguessable UUID and never receives answer keys.
    const pending = await supabaseAdmin.from("quiz_attempts").insert({
      id: sessionId,
      user_id: participantId,
      quiz_id: data.quizId,
      display_name: encodePendingAttempt(pendingState),
      score: 0,
      total: 0,
    });
    if (pending.error) throw new Error("تعذّر إنشاء جلسة المسابقة. حاول مرة أخرى.");

    return {
      questions: selected.map((question) => ({
        id: question.id,
        prompt: question.prompt,
        options: question.options,
      })),
      totalAvailable: bank.length,
      requestedCount: data.count,
      sessionToken: sessionId,
    };
  });

export const checkQuizAnswer = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      sessionToken: z.string().uuid(),
      questionId: z.string().uuid(),
      selectedIndex: z.number().int().min(0).max(3),
    }),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const attempt = await supabaseAdmin
      .from("quiz_attempts")
      .select("display_name,total,quiz_id")
      .eq("id", data.sessionToken)
      .single();
    if (attempt.error || !attempt.data || attempt.data.total !== 0)
      throw new Error("جلسة المسابقة غير موجودة أو انتهت.");

    let state: PendingAttemptState;
    try {
      state = decodePendingAttempt(attempt.data.display_name);
    } catch {
      throw new Error("بيانات جلسة المسابقة غير صالحة.");
    }

    const questionIndex = state.questionIds.indexOf(data.questionId);
    if (questionIndex < 0)
      throw new Error("هذا السؤال لا ينتمي إلى المسابقة الحالية.");
    if (state.answers[questionIndex] !== null)
      throw new Error("تم تسجيل إجابة هذا السؤال مسبقاً.");

    const question = await supabaseAdmin
      .from("quiz_questions")
      .select("options,correct_index")
      .eq("id", data.questionId)
      .eq("quiz_id", attempt.data.quiz_id)
      .single();
    if (
      question.error ||
      !question.data ||
      !Array.isArray(question.data.options) ||
      question.data.options.length !== 4 ||
      question.data.correct_index < 0 ||
      question.data.correct_index > 3
    ) throw new Error("تعذّر التحقق من إجابة السؤال.");

    state.answers[questionIndex] = data.selectedIndex;
    const updated = await supabaseAdmin
      .from("quiz_attempts")
      .update({ display_name: encodePendingAttempt(state) })
      .eq("id", data.sessionToken)
      .eq("display_name", attempt.data.display_name)
      .eq("total", 0)
      .select("id")
      .single();
    if (updated.error)
      throw new Error("تم تسجيل إجابة هذا السؤال بالفعل أو تعذّر حفظها.");

    // Deliberately reveals nothing about correctness until the whole quiz is finished.
    return { saved: true as const };
  });

export const saveAttempt = createServerFn({ method: "POST" })
  .inputValidator(z.object({ sessionToken: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const current = await supabaseAdmin
      .from("quiz_attempts")
      .select("display_name,total,quiz_id")
      .eq("id", data.sessionToken)
      .single();
    if (current.error || !current.data || current.data.total !== 0)
      throw new Error("تم حفظ هذه المسابقة مسبقاً أو أن الجلسة غير صالحة.");

    let state: PendingAttemptState;
    try {
      state = decodePendingAttempt(current.data.display_name);
    } catch {
      throw new Error("بيانات جلسة المسابقة غير صالحة.");
    }
    if (state.answers.some((answer) => answer === null))
      throw new Error("أجب عن جميع الأسئلة قبل إنهاء المسابقة.");

    const correctById = new Map<string, number>();
    const questionById = new Map<
      string,
      { prompt: string; options: string[]; correct_index: number; source: string }
    >();
    for (let start = 0; start < state.questionIds.length; start += 200) {
      const chunk = state.questionIds.slice(start, start + 200);
      const answerKey = await supabaseAdmin
        .from("quiz_questions")
        .select("id,correct_index,prompt,options,source")
        .eq("quiz_id", current.data.quiz_id)
        .in("id", chunk);
      if (answerKey.error || !answerKey.data || answerKey.data.length !== chunk.length)
        throw new Error("تعذّر التحقق من إجابات المسابقة.");
      for (const question of answerKey.data) {
        correctById.set(question.id, question.correct_index);
        questionById.set(question.id, {
          prompt: question.prompt,
          options: Array.isArray(question.options) ? question.options.map(String) : [],
          correct_index: question.correct_index,
          source: question.source,
        });
      }
    }
    const score = state.questionIds.reduce((total, questionId, index) => {
      return total + (correctById.get(questionId) === state.answers[index] ? 1 : 0);
    }, 0);

    const updated = await supabaseAdmin
      .from("quiz_attempts")
      .update({
        score,
        total: state.questionIds.length,
        display_name: state.participantName,
      })
      .eq("id", data.sessionToken)
      .eq("display_name", current.data.display_name)
      .eq("total", 0)
      .select("id")
      .single();
    if (updated.error)
      throw new Error("تعذّر حفظ النتيجة أو أن هذه الجلسة استُخدمت مسبقاً.");

    const { data: setting } = await supabaseAdmin
      .from("site_settings")
      .select("value")
      .eq("key", "quiz_points_per_correct")
      .maybeSingle();
    const configuredPoints = Number(setting?.value ?? 10);
    const pointsPerCorrect =
      Number.isInteger(configuredPoints) && configuredPoints >= 1 && configuredPoints <= 100
        ? configuredPoints
        : 10;
    // The quiz is finished and saved, so the answers can now be reviewed with their explanation.
    const review = state.questionIds.map((questionId, index) => {
      const question = questionById.get(questionId)!;
      const meta = decodeQuestionSource(question.source);
      return {
        prompt: question.prompt,
        options: question.options,
        chosenIndex: state.answers[index] ?? -1,
        correctIndex: question.correct_index,
        explanation: meta.explanation,
        reference: meta.reference,
      };
    });
    return {
      score,
      total: state.questionIds.length,
      pointsEarned: score * pointsPerCorrect,
      review,
    };
  });

export const getLeaderboard = createServerFn({ method: "GET" })
  .inputValidator(z.number().int().min(1).max(5))
  .handler(async ({ data: page }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: setting, error: settingError } = await supabaseAdmin
      .from("site_settings")
      .select("value")
      .eq("key", "quiz_points_per_correct")
      .maybeSingle();
    if (settingError) throw new Error("تعذّر تحميل إعدادات النقاط");
    const configuredPoints = Number(setting?.value ?? 10);
    const pointsPerCorrect = Number.isInteger(configuredPoints) && configuredPoints >= 1 && configuredPoints <= 100
      ? configuredPoints
      : 10;
    const attempts: {
      user_id: string;
      display_name: string;
      score: number;
      total: number;
    }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabaseAdmin
        .from("quiz_attempts")
        .select("user_id,display_name,score,total")
        .gt("total", 0)
        .order("created_at", { ascending: false })
        .range(offset, offset + 999);
      if (error) throw new Error("تعذّر تحميل لوحة الشرف");
      attempts.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    const grouped = new Map<
      string,
      { displayName: string; points: number; correct: number; total: number; completed: number }
    >();
    for (const attempt of attempts) {
      const current = grouped.get(attempt.user_id) ?? {
        displayName: attempt.display_name,
        points: 0,
        correct: 0,
        total: 0,
        completed: 0,
      };
      current.points += attempt.score * pointsPerCorrect;
      current.correct += attempt.score;
      current.total += attempt.total;
      current.completed += 1;
      grouped.set(attempt.user_id, current);
    }
    const leaders = [...grouped.values()].sort((a, b) => {
      const accuracyA = a.total ? a.correct / a.total : 0;
      const accuracyB = b.total ? b.correct / b.total : 0;
      return b.points - a.points || accuracyB - accuracyA || b.completed - a.completed;
    });
    const top100 = leaders.slice(0, 100);
    const start = (page - 1) * 20;
    return {
      entries: top100.slice(start, start + 20).map((entry, index) => ({
        ...entry,
        rank: start + index + 1,
        accuracy: entry.total ? Math.round((entry.correct / entry.total) * 100) : 0,
        level:
          entry.points >= 300 ? "بطل المعرفة" :
          entry.points >= 150 ? "متميز" :
          entry.points >= 50 ? "متقدم" : "مبتدئ",
      })),
      totalParticipants: grouped.size,
      totalPages: Math.max(1, Math.ceil(top100.length / 20)),
      page,
    };
  });

export const getAdminQuizQuestions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ quizId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const questions: Database["public"]["Tables"]["quiz_questions"]["Row"][] = [];
    for (let offset = 0; ; offset += 1000) {
      const result = await supabaseAdmin
        .from("quiz_questions")
        .select("*")
        .eq("quiz_id", data.quizId)
        .order("sort_order")
        .range(offset, offset + 999);
      if (result.error) throw new Error("تعذّر تحميل أسئلة الإدارة");
      questions.push(...(result.data ?? []));
      if (!result.data || result.data.length < 1000) break;
    }
    return questions;
  });

export const getAdminAttempts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.number().int().min(1).max(10000))
  .handler(async ({ data: page, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const from = (page - 1) * 20;
    const [rows, count] = await Promise.all([
      supabaseAdmin
        .from("quiz_attempts")
        .select("id,user_id,display_name,score,total,quiz_id,created_at", { count: "exact" })
        .gt("total", 0)
        .order("created_at", { ascending: false })
        .range(from, from + 19),
      supabaseAdmin
        .from("quiz_attempts")
        .select("id", { count: "exact", head: true })
        .gt("total", 0),
    ]);
    if (rows.error || count.error) throw new Error("تعذّر تحميل النتائج");
    const total = count.count ?? 0;
    return {
      entries: rows.data ?? [],
      total,
      totalPages: Math.max(1, Math.ceil(total / 20)),
      page,
    };
  });

export const deleteAdminAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ attemptId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.from("quiz_attempts").delete().eq("id", data.attemptId);
    if (result.error) throw new Error("تعذّر حذف النتيجة");
    return { success: true };
  });

export const updateAdminAttemptScore = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ attemptId: z.string().uuid(), score: z.number().int().min(0).max(MAX_QUIZ_QUESTIONS) }),
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const current = await supabaseAdmin
      .from("quiz_attempts")
      .select("total,user_id")
      .eq("id", data.attemptId)
      .single();
    if (!current.error && current.data?.user_id === context.userId)
      throw new Error("لا يمكن تعديل نقاط محاولتك الشخصية.");
    if (current.error || !current.data || data.score > current.data.total)
      throw new Error("قيمة النقاط غير صالحة");
    const result = await supabaseAdmin
      .from("quiz_attempts")
      .update({ score: data.score })
      .eq("id", data.attemptId);
    if (result.error) throw new Error("تعذّر تعديل النقاط");
    return { success: true };
  });


type QuestionRow = Database["public"]["Tables"]["quiz_questions"]["Row"];
type AdminDb = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

async function allQuestions(db: AdminDb, quizId?: string) {
  const rows: QuestionRow[] = [];
  for (let offset = 0; ; offset += 1000) {
    let query = db.from("quiz_questions").select("*").order("sort_order").range(offset, offset + 999);
    if (quizId) query = query.eq("quiz_id", quizId);
    const page = await query;
    if (page.error) throw new Error("تعذّر قراءة بنك الأسئلة من قاعدة البيانات.");
    rows.push(...(page.data ?? []));
    if (!page.data || page.data.length < 1000) break;
  }
  return rows;
}

const QUIZ_LEVEL_FROM_TEXT: Record<string, number> = { easy: 1, medium: 2, hard: 3 };

/** Admin only: every question of every quiz, with its level, section, explanation and source. */
export const getAdminQuestionBank = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({}))
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const quizzes = await supabaseAdmin
      .from("quizzes")
      .select("id,title,level,category_slug")
      .order("created_at");
    if (quizzes.error) throw new Error("تعذّر تحميل المسابقات.");
    const rows = await allQuestions(supabaseAdmin);
    return {
      quizzes: quizzes.data ?? [],
      questions: rows.map((row) => {
        const meta = decodeQuestionSource(row.source);
        return {
          id: row.id,
          quizId: row.quiz_id,
          prompt: row.prompt,
          options: Array.isArray(row.options) ? row.options.map(String) : [],
          correctIndex: row.correct_index,
          level: levelOfSortOrder(row.sort_order),
          section: meta.section,
          explanation: meta.explanation,
          reference: meta.reference,
        };
      }),
    };
  });

const questionInput = z.object({
  id: z.string().uuid().optional(),
  quizId: z.string().uuid(),
  prompt: z.string().trim().min(5, "اكتب نص السؤال.").max(600),
  options: z
    .array(z.string().trim().min(1, "اكتب الاختيارات الأربعة.").max(300))
    .length(4, "يجب أن يكون للسؤال أربعة اختيارات."),
  correctIndex: z.number().int().min(0).max(3),
  level: z.number().int().min(1).max(4),
  section: z.enum(SECTION_VALUES),
  explanation: z.string().trim().max(1500).default(""),
  reference: z.string().trim().min(3, "اكتب المصدر أو المرجع.").max(600),
});

/** Admin only: add a new question or edit an existing one (any field, including level and section). */
export const saveAdminQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(questionInput)
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    if (new Set(data.options.map((option) => option.trim())).size !== 4)
      throw new Error("يجب أن تكون الاختيارات الأربعة مختلفة.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const quiz = await supabaseAdmin.from("quizzes").select("id").eq("id", data.quizId).maybeSingle();
    if (quiz.error || !quiz.data) throw new Error("المسابقة غير موجودة.");

    const siblings = await allQuestions(supabaseAdmin, data.quizId);
    const identity = questionIdentity({ prompt: data.prompt, options: data.options });
    if (siblings.some((row) => row.id !== data.id && questionIdentity(row) === identity))
      throw new Error("هذا السؤال موجود بالفعل في المسابقة نفسها.");

    const source = encodeQuestionSource({
      section: data.section,
      reference: data.reference,
      explanation: data.explanation,
    });
    if (data.id) {
      const current = await supabaseAdmin
        .from("quiz_questions")
        .select("sort_order")
        .eq("id", data.id)
        .maybeSingle();
      if (current.error || !current.data) throw new Error("السؤال غير موجود.");
      const position = current.data.sort_order % LEVEL_BLOCK;
      const updated = await supabaseAdmin
        .from("quiz_questions")
        .update({
          quiz_id: data.quizId,
          prompt: data.prompt,
          options: data.options,
          correct_index: data.correctIndex,
          source,
          sort_order: data.level * LEVEL_BLOCK + position,
        })
        .eq("id", data.id);
      if (updated.error) throw new Error("تعذّر حفظ التعديل.");
      return { id: data.id, created: false };
    }
    const position = siblings.reduce((max, row) => Math.max(max, row.sort_order % LEVEL_BLOCK), 0) + 1;
    const inserted = await supabaseAdmin
      .from("quiz_questions")
      .insert({
        quiz_id: data.quizId,
        prompt: data.prompt,
        options: data.options,
        correct_index: data.correctIndex,
        source,
        sort_order: data.level * LEVEL_BLOCK + position,
      })
      .select("id")
      .single();
    if (inserted.error) throw new Error("تعذّر إضافة السؤال.");
    return { id: inserted.data.id, created: true };
  });

export const deleteAdminQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const removed = await supabaseAdmin.from("quiz_questions").delete().eq("id", data.id);
    if (removed.error) throw new Error("تعذّر حذف السؤال.");
    return { success: true };
  });

/**
 * Admin only, safe to run again: loads the whole question bank into the database.
 * - The Mushaf bank (generated from the stored Mushaf text) goes to «رحلة مع القرآن الكريم».
 * - The reviewed questions go to the quiz of their section (the «العقيدة والعبادات والصحابة» quiz
 *   is created if it does not exist).
 * - Existing questions are never deleted. Questions without a level get the level of their quiz
 *   and the section of their quiz, so they stop showing as «غير مصنّف».
 * - Questions already present (same text and options) are skipped, so nothing is duplicated.
 */
export const importFullQuestionBank = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({}))
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const quizzes = await supabaseAdmin.from("quizzes").select("id,title,level");
    if (quizzes.error) throw new Error("تعذّر تحميل المسابقات.");
    const quizIds = {} as Record<BankQuizKey, string>;
    for (const key of Object.keys(BANK_QUIZZES) as BankQuizKey[]) {
      const spec = BANK_QUIZZES[key];
      const found =
        quizzes.data.find((quiz) => spec.id && quiz.id === spec.id) ??
        quizzes.data.find((quiz) => quiz.title.trim() === spec.title);
      if (found) {
        quizIds[key] = found.id;
        continue;
      }
      const created = await supabaseAdmin
        .from("quizzes")
        .insert({
          title: spec.title,
          description: spec.description,
          level: spec.level,
          category_slug: spec.category_slug,
          ...(spec.id ? { id: spec.id } : {}),
        })
        .select("id")
        .single();
      if (created.error) throw new Error(`تعذّر إنشاء مسابقة «${spec.title}».`);
      quizIds[key] = created.data.id;
    }

    // Planned rows per quiz.
    const planned = new Map<string, { prompt: string; options: string[]; correct_index: number; source: string; level: number }[]>();
    const plan = (quizId: string, row: { prompt: string; options: string[]; correct_index: number; source: string; level: number }) => {
      planned.set(quizId, [...(planned.get(quizId) ?? []), row]);
    };

    const surahs = await supabaseAdmin
      .from("quran_surahs")
      .select("id,name,total_verses,type,verses")
      .order("id")
      .limit(114);
    if (surahs.error || !surahs.data) throw new Error("تعذّر تحميل بيانات المصحف.");
    for (const question of generateQuranQuestionBank(surahs.data as unknown as SurahData[])) {
      plan(quizIds.mushaf, {
        prompt: question.prompt,
        options: question.options,
        correct_index: question.correct_index,
        source: encodeQuestionSource({ section: "quran", reference: question.source, explanation: "" }),
        level: question.level,
      });
    }
    for (const question of curatedQuestionBank()) {
      plan(quizIds[SECTION_QUIZ[question.section]], {
        prompt: question.prompt,
        options: question.options,
        correct_index: question.correct_index,
        source: encodeQuestionSource({
          section: question.section,
          reference: question.reference,
          explanation: question.explanation,
        }),
        level: question.level,
      });
    }

    const quizSection: Record<string, QuestionSection> = {
      [quizIds.mushaf]: "quran",
      [quizIds.sunnah]: "hadith",
      [quizIds.quran]: "quran",
      [quizIds.faith]: "aqeedah",
    };
    let added = 0;
    let skipped = 0;
    let classified = 0;
    const allQuizzes = await supabaseAdmin.from("quizzes").select("id,level");
    if (allQuizzes.error) throw new Error("تعذّر تحميل المسابقات.");
    for (const quiz of allQuizzes.data) {
      const existing = await allQuestions(supabaseAdmin, quiz.id);
      // 1) Classify old questions that have no level, without changing their text.
      const fallbackLevel = QUIZ_LEVEL_FROM_TEXT[quiz.level] ?? 1;
      for (const row of existing) {
        const meta = decodeQuestionSource(row.source);
        const level = levelOfSortOrder(row.sort_order);
        if (level && meta.section) continue;
        const section = meta.section || quizSection[quiz.id];
        const update: { sort_order?: number; source?: string } = {};
        if (!level) update.sort_order = fallbackLevel * LEVEL_BLOCK + (row.sort_order % LEVEL_BLOCK);
        if (!meta.section && section) update.source = encodeQuestionSource({ ...meta, section });
        if (!Object.keys(update).length) continue;
        const result = await supabaseAdmin.from("quiz_questions").update(update).eq("id", row.id);
        if (result.error) throw new Error("تعذّر تصنيف الأسئلة القديمة.");
        classified += 1;
      }
      // 2) Add the planned questions that are not there yet.
      const rows = planned.get(quiz.id) ?? [];
      if (!rows.length) continue;
      const seen = new Set(existing.map((row) => questionIdentity(row)));
      let position = existing.reduce((max, row) => Math.max(max, row.sort_order % LEVEL_BLOCK), 0);
      const inserts = [];
      for (const row of rows) {
        const identity = questionIdentity(row);
        if (seen.has(identity)) {
          skipped += 1;
          continue;
        }
        seen.add(identity);
        position += 1;
        inserts.push({
          quiz_id: quiz.id,
          prompt: row.prompt,
          options: row.options,
          correct_index: row.correct_index,
          source: row.source,
          sort_order: row.level * LEVEL_BLOCK + position,
        });
      }
      for (let start = 0; start < inserts.length; start += 200) {
        const insert = await supabaseAdmin.from("quiz_questions").insert(inserts.slice(start, start + 200));
        if (insert.error) throw new Error(`تمت إضافة ${added + start} سؤال ثم تعذّر إكمال الإضافة.`);
      }
      added += inserts.length;
    }
    return { added, skipped, classified };
  });

/** The signed-in student's own finished quiz results (never another account's). */
export const getMyQuizResults = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({}))
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [attempts, quizzes] = await Promise.all([
      supabaseAdmin
        .from("quiz_attempts")
        .select("id,quiz_id,score,total,created_at,display_name")
        .eq("user_id", context.userId)
        .gt("total", 0)
        .order("created_at", { ascending: false })
        .limit(100),
      supabaseAdmin.from("quizzes").select("id,title"),
    ]);
    if (attempts.error) throw new Error("تعذّر تحميل نتائجك.");
    const titles = new Map((quizzes.data ?? []).map((quiz) => [quiz.id, quiz.title]));
    return (attempts.data ?? []).map((attempt) => ({
      id: attempt.id,
      quizTitle: titles.get(attempt.quiz_id) ?? "مسابقة",
      score: attempt.score,
      total: attempt.total,
      createdAt: attempt.created_at,
    }));
  });

/** Admin only: student accounts (every account that is not the administrator). */
export const getAdminStudents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({}))
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admins = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin");
    if (admins.error) throw new Error("تعذّر تحميل الصلاحيات.");
    const adminIds = new Set(admins.data.map((row) => row.user_id));
    const users = [];
    for (let page = 1; page <= 50; page++) {
      const result = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
      if (result.error) throw new Error("تعذّر تحميل حسابات الطلاب.");
      users.push(...result.data.users);
      if (result.data.users.length < 1000) break;
    }
    const students = users.filter((user) => !adminIds.has(user.id));
    const counts = new Map<string, { attempts: number; best: number }>();
    for (let start = 0; start < students.length; start += 200) {
      const ids = students.slice(start, start + 200).map((user) => user.id);
      if (!ids.length) break;
      const attempts = await supabaseAdmin
        .from("quiz_attempts")
        .select("user_id,score,total")
        .in("user_id", ids)
        .gt("total", 0);
      for (const attempt of attempts.data ?? []) {
        const entry = counts.get(attempt.user_id) ?? { attempts: 0, best: 0 };
        entry.attempts += 1;
        entry.best = Math.max(entry.best, Math.round((attempt.score / attempt.total) * 100));
        counts.set(attempt.user_id, entry);
      }
    }
    return students
      .map((user) => {
        const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
        const text = (key: string) => (typeof meta[key] === "string" ? (meta[key] as string) : "");
        const bannedUntil = (user as { banned_until?: string | null }).banned_until ?? null;
        return {
          id: user.id,
          email: user.email ?? "",
          fullName: text("full_name"),
          phone: text("phone"),
          city: text("city"),
          createdAt: user.created_at,
          lastSignInAt: user.last_sign_in_at ?? null,
          confirmed: Boolean(user.email_confirmed_at),
          suspended: Boolean(bannedUntil && new Date(bannedUntil).getTime() > Date.now()),
          attempts: counts.get(user.id)?.attempts ?? 0,
          bestPercentage: counts.get(user.id)?.best ?? 0,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });

/** Admin only: manage one student account. The administrator account itself can never be changed here. */
export const manageAdminStudent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      userId: z.string().uuid(),
      action: z.enum(["suspend", "activate", "confirm", "delete", "rename"]),
      fullName: z.string().trim().min(2).max(80).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    if (data.userId === context.userId) throw new Error("لا يمكن تعديل حساب المسؤول من هنا.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const role = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("user_id", data.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (role.error) throw new Error("تعذّر التحقق من صلاحيات الحساب.");
    if (role.data) throw new Error("لا يمكن تعديل حساب المسؤول من هنا.");
    const auth = supabaseAdmin.auth.admin;
    let result: { error: unknown };
    if (data.action === "delete") result = await auth.deleteUser(data.userId);
    else if (data.action === "suspend") result = await auth.updateUserById(data.userId, { ban_duration: "876000h" });
    else if (data.action === "activate") result = await auth.updateUserById(data.userId, { ban_duration: "none" });
    else if (data.action === "confirm") result = await auth.updateUserById(data.userId, { email_confirm: true });
    else {
      if (!data.fullName) throw new Error("اكتب اسم الطالب.");
      const current = await auth.getUserById(data.userId);
      if (current.error || !current.data.user) throw new Error("الحساب غير موجود.");
      result = await auth.updateUserById(data.userId, {
        user_metadata: { ...(current.data.user.user_metadata ?? {}), full_name: data.fullName },
      });
    }
    if (result.error) throw new Error("تعذّر تنفيذ العملية على حساب الطالب.");
    return { success: true };
  });

/** Short-lived reading links for media files that published posts actually reference. */
export const getMediaUrl = createServerFn({ method: "GET" })
  .inputValidator(z.string().min(1).max(500))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const used = await supabaseAdmin
      .from("posts")
      .select("id")
      .neq("kind", "video_hidden")
      .or(`image_path.eq.${JSON.stringify(data)},video_url.eq.${JSON.stringify(data)}`)
      .limit(1);
    if (used.error || !used.data?.length) return "";
    const signed = await supabaseAdmin.storage.from("site-media").createSignedUrl(data, 3600);
    return signed.data?.signedUrl ?? "";
  });
