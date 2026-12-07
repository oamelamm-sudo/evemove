import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";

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

type QuizQuestionSecret = {
  id: string;
  correctIndex: number;
  options: string[];
  source: string;
};
type QuizSession = {
  sessionId: string;
  quizId: string;
  participantName: string;
  issuedAt: number;
  questions: QuizQuestionSecret[];
};
type PendingAttemptState = {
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
async function sessionCryptoKey() {
  const secret = process.env["QUIZ_SESSION_SECRET"];
  if (!secret || secret.length < 32)
    throw new Error("يلزم إعداد سر جلسات المسابقات في إعدادات الخادم.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
async function encryptQuizSession(session: QuizSession) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await sessionCryptoKey();
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(JSON.stringify(session)),
  );
  return `${toBase64Url(iv)}.${toBase64Url(new Uint8Array(encrypted))}`;
}
async function encodePendingAttempt(state: PendingAttemptState) {
  const encoded = new TextEncoder().encode(JSON.stringify(state));
  return `__quiz_pending__:${toBase64Url(encoded)}`;
}
function decodePendingAttempt(value: string): PendingAttemptState {
  if (!value.startsWith("__quiz_pending__:")) throw new Error("Invalid pending attempt");
  const json = new TextDecoder().decode(fromBase64Url(value.slice("__quiz_pending__:".length)));
  const state = JSON.parse(json) as PendingAttemptState;
  if (!Array.isArray(state.answers) || state.answers.length < 10 || state.answers.length > 30 ||
      state.answers.some((answer) => answer !== null && (!Number.isInteger(answer) || answer < 0 || answer > 3))) {
    throw new Error("Invalid answer state");
  }
  return state;
}
async function decryptQuizSession(token: string): Promise<QuizSession> {
  try {
    if (token.length > 50000) throw new Error("Invalid token");
    const [ivText, cipherText, extra] = token.split(".");
    if (!ivText || !cipherText || extra) throw new Error("Invalid token");
    const key = await sessionCryptoKey();
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64Url(ivText) },
      key,
      fromBase64Url(cipherText),
    );
    const session = JSON.parse(new TextDecoder().decode(decrypted)) as QuizSession;
    if (
      !session.sessionId ||
      !session.quizId ||
      !session.participantName ||
      !Array.isArray(session.questions) ||
      ![10, 20, 30].includes(session.questions.length) ||
      Date.now() - session.issuedAt > 4 * 60 * 60 * 1000 ||
      session.issuedAt > Date.now() + 60_000
    ) throw new Error("Expired session");
    return session;
  } catch {
    throw new Error("جلسة المسابقة غير صالحة أو انتهت صلاحيتها. ابدأ مسابقة جديدة.");
  }
}
async function requireAdmin(context: {
  supabase: ReturnType<typeof publicClient>;
  userId: string;
  claims: { email?: unknown };
}) {
  const allowedEmail = process.env["ADMIN_EMAIL"]?.trim().toLowerCase();
  const signedInEmail = String(context.claims.email ?? "").trim().toLowerCase();
  if (!allowedEmail || !signedInEmail || signedInEmail !== allowedEmail)
    throw new Error("البريد الإلكتروني غير مصرح له بإدارة الموقع.");
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error || data !== true) throw new Error("هذا الحساب لا يحمل دور المسؤول.");
}

export const getAdminStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({}))
  .handler(async ({ context }) => {
    try {
      await requireAdmin(context);
      return true;
    } catch {
      return false;
    }
  });

export const getLibrary = createServerFn({ method: "GET" }).handler(async () => {
  const db = publicClient();
  const [categories, quizzes] = await Promise.all([
    db.from("categories").select("*").order("sort_order").limit(100),
    db.from("quizzes").select("*").order("created_at", { ascending: false }).limit(100),
  ]);
  if (categories.error || quizzes.error) throw new Error("تعذّر تحميل المكتبة");
  const posts: Database["public"]["Tables"]["posts"]["Row"][] = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await db
      .from("posts")
      .select("*")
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
  };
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
    for (let offset = 0; ; offset += 1000) {
      const page = await supabaseAdmin
        .from("quiz_questions")
        .select("id,options,correct_index")
        .eq("quiz_id", data)
        .range(offset, offset + 999);
      if (page.error) throw new Error("تعذّر تحميل عدد الأسئلة");
      questionCount += (page.data ?? []).filter(
        (question) =>
          Array.isArray(question.options) &&
          question.options.length === 4 &&
          question.correct_index >= 0 &&
          question.correct_index < 4,
      ).length;
      if (!page.data || page.data.length < 1000) break;
    }
    return { quiz, questionCount };
  });

export const startQuiz = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      quizId: z.string().uuid(),
      count: z.union([z.literal(10), z.literal(20), z.literal(30)]),
      participantId: z.string().uuid(),
      name: z.string().trim().min(2).max(40),
    }),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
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
      if (page.error) throw new Error("تعذّر تحميل الأسئلة");
      for (const question of page.data ?? []) {
        if (
          !Array.isArray(question.options) ||
          question.options.length !== 4 ||
          question.correct_index < 0 ||
          question.correct_index > 3
        ) continue;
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
    if (bank.length < data.count)
      return { questions: [], totalAvailable: bank.length, sessionToken: "" };
    const shuffled = [...bank];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const randomValue = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
      const j = randomValue % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const selected = shuffled.slice(0, data.count);
    const sessionId = crypto.randomUUID();
    const session: QuizSession = {
      sessionId,
      quizId: data.quizId,
      participantName: data.name,
      issuedAt: Date.now(),
      questions: selected.map((q) => ({
        id: q.id,
        correctIndex: q.correct_index,
        options: q.options.map(String),
        source: q.source,
      })),
    };
    const sessionToken = await encryptQuizSession(session);
    // The chosen answer indexes are persisted server-side in a pending record.
    const pendingDisplayName = await encodePendingAttempt({
      answers: Array.from({ length: data.count }, () => null),
    });
    const pending = await supabaseAdmin.from("quiz_attempts").insert({
      id: sessionId,
      user_id: data.participantId,
      quiz_id: data.quizId,
      display_name: pendingDisplayName,
      score: 0,
      total: 0,
    });
    if (pending.error) throw new Error("تعذّر بدء جلسة المسابقة. حاول مرة أخرى.");
    return {
      questions: selected.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options.map(String),
        source: q.source,
      })),
      totalAvailable: bank.length,
      sessionToken,
    };
  });

export const checkQuizAnswer = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      sessionToken: z.string().min(20).max(50000),
      questionId: z.string().uuid(),
      selectedIndex: z.number().int().min(0).max(3),
    }),
  )
  .handler(async ({ data }) => {
    const session = await decryptQuizSession(data.sessionToken);
    const questionIndex = session.questions.findIndex((item) => item.id === data.questionId);
    if (questionIndex < 0) throw new Error("السؤال لا ينتمي إلى هذه المسابقة.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const attempt = await supabaseAdmin
      .from("quiz_attempts")
      .select("display_name,total")
      .eq("id", session.sessionId)
      .eq("quiz_id", session.quizId)
      .single();
    if (attempt.error || !attempt.data || attempt.data.total !== 0)
      throw new Error("انتهت جلسة المسابقة أو أنها غير صالحة.");
    let state: PendingAttemptState;
    try {
      state = decodePendingAttempt(attempt.data.display_name);
    } catch {
      throw new Error("جلسة المسابقة غير صالحة.");
    }
    if (state.answers.length !== session.questions.length || state.answers[questionIndex] !== null)
      throw new Error("تم تسجيل إجابة هذا السؤال مسبقاً.");
    state.answers[questionIndex] = data.selectedIndex;
    const nextDisplayName = await encodePendingAttempt(state);
    const updated = await supabaseAdmin
      .from("quiz_attempts")
      .update({ display_name: nextDisplayName })
      .eq("id", session.sessionId)
      .eq("display_name", attempt.data.display_name)
      .eq("total", 0)
      .select("id")
      .single();
    if (updated.error) throw new Error("تم تسجيل إجابة هذا السؤال مسبقاً أو تعذّر حفظها.");
    const question = session.questions[questionIndex];
    if (!question) throw new Error("السؤال غير موجود في جلسة المسابقة.");
    return {
      isCorrect: question.correctIndex === data.selectedIndex,
      correctAnswer: question.options[question.correctIndex],
      explanation: question.source,
    };
  });

export const saveAttempt = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      sessionToken: z.string().min(20).max(50000),
    }),
  )
  .handler(async ({ data }) => {
    const session = await decryptQuizSession(data.sessionToken);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const current = await supabaseAdmin
      .from("quiz_attempts")
      .select("display_name,total")
      .eq("id", session.sessionId)
      .eq("quiz_id", session.quizId)
      .single();
    if (current.error || !current.data || current.data.total !== 0)
      throw new Error("تم حفظ هذه المسابقة مسبقاً أو أن الجلسة غير صالحة.");
    let state: PendingAttemptState;
    try {
      state = decodePendingAttempt(current.data.display_name);
    } catch {
      throw new Error("جلسة المسابقة غير صالحة.");
    }
    if (
      state.answers.length !== session.questions.length ||
      state.answers.some((answer) => answer === null)
    ) throw new Error("لم تُجب عن جميع الأسئلة.");
    const score = session.questions.reduce(
      (sum, question, index) => sum + (question.correctIndex === state.answers[index] ? 1 : 0),
      0,
    );
    const updated = await supabaseAdmin
      .from("quiz_attempts")
      .update({
        score,
        total: session.questions.length,
        display_name: session.participantName,
      })
      .eq("id", session.sessionId)
      .eq("display_name", current.data.display_name)
      .eq("total", 0)
      .select("id")
      .single();
    if (updated.error) throw new Error("تعذّر حفظ النتيجة أو أن الجلسة استُخدمت مسبقاً.");
    const { data: setting } = await supabaseAdmin
      .from("site_settings")
      .select("value")
      .eq("key", "quiz_points_per_correct")
      .maybeSingle();
    const configuredPoints = Number(setting?.value ?? 10);
    const pointsPerCorrect = Number.isInteger(configuredPoints) && configuredPoints >= 1 && configuredPoints <= 100
      ? configuredPoints
      : 10;
    return {
      score,
      total: session.questions.length,
      pointsEarned: score * pointsPerCorrect,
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
  .inputValidator(z.object({ attemptId: z.string().uuid(), score: z.number().int().min(0).max(30) }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const current = await supabaseAdmin
      .from("quiz_attempts")
      .select("total")
      .eq("id", data.attemptId)
      .single();
    if (current.error || !current.data || data.score > current.data.total)
      throw new Error("قيمة النقاط غير صالحة");
    const result = await supabaseAdmin
      .from("quiz_attempts")
      .update({ score: data.score })
      .eq("id", data.attemptId);
    if (result.error) throw new Error("تعذّر تعديل النقاط");
    return { success: true };
  });
