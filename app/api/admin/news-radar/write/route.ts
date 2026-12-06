
import { NextResponse } from "next/server";
import { searchGeminiSources } from "../../../../../lib/gemini";
import { generateAIText } from "../../../../../lib/ai/provider-manager";
import { requireAdmin } from "../../../../../lib/auth/session";

type DataRecord = Record<string, unknown>;

function asRecord(value: unknown): DataRecord {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as DataRecord)
    : {};
}

function cleanText(value: unknown, max = 3000): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanStringArray(value: unknown, maxItems = 20): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, 1500))
    .filter(Boolean)
    .slice(0, maxItems);
}

function cleanObjectArray(value: unknown, maxItems = 20): DataRecord[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter(
      (item): item is DataRecord =>
        !!item && typeof item === "object" && !Array.isArray(item)
    )
    .slice(0, maxItems);
}

function parseModelJson(text: string): DataRecord {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  try {
    return asRecord(JSON.parse(cleaned));
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");

    if (start < 0 || end <= start) {
      throw new Error("تعذر قراءة صيغة مسودة الخبر التي أعادها النموذج.");
    }

    return asRecord(JSON.parse(cleaned.slice(start, end + 1)));
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin();

    const contentType = request.headers.get("content-type") ?? "";

    if (!contentType.includes("application/json")) {
      return NextResponse.json(
        { error: "يجب إرسال البيانات بصيغة JSON." },
        { status: 415 }
      );
    }

    const rawBody = await request.text();

    if (rawBody.length > 100_000) {
      return NextResponse.json(
        { error: "حجم بيانات الحدث أكبر من الحد المسموح." },
        { status: 413 }
      );
    }

    let body: DataRecord;

    try {
      body = asRecord(JSON.parse(rawBody));
    } catch {
      return NextResponse.json(
        { error: "بيانات الطلب غير صالحة." },
        { status: 400 }
      );
    }

    const event = asRecord(body.event);
    const headline = cleanText(event.headline, 500);

    if (!headline) {
      return NextResponse.json(
        { error: "عنوان الحدث غير موجود." },
        { status: 400 }
      );
    }

    const eventBrief = {
      headline,
      summary: cleanText(event.summary, 3000),
      agreements: cleanStringArray(event.agreements),
      differences: cleanStringArray(event.differences),
      verificationNeeded: cleanStringArray(event.verificationNeeded),
      importance: cleanText(event.importance, 500),
      sourceNames: cleanStringArray(event.sourceNames, 30),
      independenceLabel: cleanText(event.independenceLabel, 300),
      originalSources: cleanStringArray(event.originalSources, 30),
      attributionNotes: cleanStringArray(event.attributionNotes),
      numericFindings: cleanObjectArray(event.numericFindings, 30),
      articles: cleanObjectArray(event.sources, 20).map((item) => ({
        sourceName: cleanText(item.sourceName, 200),
        title: cleanText(item.title, 500),
        summary: cleanText(item.summary, 1500),
        link: cleanText(item.link, 1000),
        publishedAt: cleanText(item.publishedAt, 100),
      })),
    };

    // المرحلة الأولى: البحث الخارجي والتحقق.
    // في حال تعطل Gemini أو نفاد حصته، نستخدم مصادر News Radar
    // المتوفرة ونواصل إنشاء المسودة بدلاً من إيقاف العملية.

    const researchPrompt = `
أنت باحث صحفي في منصة «نافذة العالم».

ابحث عن الحدث التالي باستخدام Google Search.

ملف الحدث:
${JSON.stringify(eventBrief, null, 2)}

متطلبات البحث:
1. ابحث عن البيانات والوثائق والتصريحات الأصلية المرتبطة بالحدث.
2. أعط الأولوية للجهات الرسمية صاحبة البيانات والتقارير الأولية.
3. ابحث عن تقارير صحفية موثوقة تساعد على فهم السياق.
4. ميّز بين صدور التصريح وثبوت صحة مضمونه.
5. قارن الأرقام والتواريخ والوحدات والفترات الزمنية.
6. وضّح الاختلافات والمعلومات التي لم تتمكن من حسمها.
7. لا تخترع مصادر أو روابط أو اقتباسات أو أرقاماً.
8. لا تنسخ فقرات من المصادر.

أعد نتائج البحث في نص واضح ومنظم يشمل:
- الحقائق التي تدعمها المصادر.
- التصريحات والادعاءات مع نسبتها إلى أصحابها.
- الأرقام والتواريخ.
- اختلاف الروايات.
- المعلومات التي لم يتم التحقق منها.
- سياق الحدث.

لا تكتب الخبر النهائي ولا تنشئ JSON.
`;

    let researchText = "";
    let researchSources: unknown[] = [];
    let researchFallback = false;

    try {
      const research = await searchGeminiSources(researchPrompt);

      researchText = research.text || "";
      researchSources = research.sources ?? [];

      // إذا نجح الاتصال ولكن لم يعثر على مصادر،
      // نستخدم المصادر الموجودة في News Radar.
      if (!researchSources.length) {
        researchFallback = true;
      }
    } catch (researchError) {
      researchFallback = true;

      console.warn(
        "News Writer: External research unavailable. Using News Radar sources.",
        researchError
      );
    }

    // البديل عند فشل البحث الخارجي.
    if (researchFallback) {
      researchText = `
تعذر إجراء بحث خارجي إضافي باستخدام Gemini.

سيتم الاعتماد على المعلومات والمصادر التي وصلت من News Radar.

تنبيه تحريري:
- لم يتم إجراء تحقق خارجي إضافي.
- يجب التعامل مع المعلومات باعتبارها غير مكتملة التحقق.
- لا تضف معلومات غير موجودة في المصادر المتاحة.
- يجب توضيح أي نقص في التحقق داخل المسودة.
- يجب أن تخضع المسودة لمراجعة بشرية قبل النشر.
`;

      researchSources = eventBrief.articles.filter(
        (article) => article.title || article.link || article.summary
      );
    }

    if (!researchSources.length) {
      return NextResponse.json(
        {
          error:
            "تعذر البحث الخارجي ولم تتوفر مصادر كافية لإنشاء مسودة موثوقة.",
          research: researchText,
          researchFallback,
        },
        { status: 422 }
      );
    }

    // المرحلة الثانية: الكتابة باستخدام المحرك متعدد المزودات.
    // مدير المزوّدات مسؤول عن اختيار المزود المتاح.

    const writingPrompt = `
أنت محرر صحفي محترف في منصة «نافذة العالم».

اكتب مسودة خبر صحفي عربية متكاملة اعتماداً على ملف الحدث
ونتائج البحث والمصادر المتاحة أدناه فقط.

ملف الحدث:
${JSON.stringify(eventBrief, null, 2)}

نتائج البحث والتحقق:
${researchText}

المصادر:
${JSON.stringify(researchSources, null, 2)}

${researchFallback
  ? `
تنبيه مهم:
تعذر إجراء بحث خارجي إضافي.
اعتمد حصراً على المعلومات الواردة في ملف الحدث والمصادر المتاحة.
لا تدّعِ إجراء تحقق مستقل.
وضّح المعلومات غير المؤكدة ونقاط التحقق المطلوبة.
`
  : ""}

القواعد التحريرية الإلزامية:
- استخدم المعلومات المدعومة بالمصادر فقط.
- لا تخترع أرقاماً أو تواريخ أو تصريحات أو معلومات.
- لا تنسب معلومة إلى مصدر لا يدعمها.
- فرّق بين الوقائع والتصريحات والادعاءات والتقديرات.
- لا تعتبر البيان الرسمي تحققاً مستقلاً من ادعاءات الجهة.
- لا تدّعِ استقلال مصدرين لمجرد اختلاف اسمي المؤسستين.
- عند تعارض الروايات، انسب كل رواية إلى صاحبها واشرح الاختلاف.
- اذكر المعلومات التي لم يتم التحقق منها.
- لا تنسخ النصوص حرفياً.
- لا تخترع روابط أو مصادر.
- لا تضف توقعات مستقبلية غير مدعومة.
- اكتب بلغة عربية صحفية واضحة ومتوازنة.
- اجعل العنوان دقيقاً وغير مضلل.
- اجعل الملخص موجزاً ويعكس أهم معلومة.
- استخدم فقرات مترابطة في نص الخبر.
- المسودة تحتاج مراجعة بشرية قبل النشر.

أعد JSON صالحاً فقط دون Markdown أو نص خارجه، بهذه البنية:

{
  "title": "عنوان رئيسي",
  "subtitle": "عنوان فرعي",
  "summary": "ملخص صحفي موجز",
  "content": "نص الخبر الكامل بفقرات واضحة",
  "seoTitle": "عنوان مناسب لمحركات البحث",
  "seoDescription": "وصف موجز لمحركات البحث",
  "keywords": ["كلمة مفتاحية"],
  "factChecks": ["معلومة وما يدعمها وحدود دعمها"],
  "unresolvedPoints": ["نقطة لم تحسم وتحتاج مراجعة"],
  "confidenceNotes": ["ملاحظات تحريرية عن حدود المعلومات"]
}
`;

    const generatedText = await generateAIText(writingPrompt);

    const parsed = parseModelJson(generatedText);

    const draft = {
      title: cleanText(parsed.title, 300),
      subtitle: cleanText(parsed.subtitle, 500),
      summary: cleanText(parsed.summary, 2000),
      content: cleanText(parsed.content, 30_000),
      seoTitle: cleanText(parsed.seoTitle, 300),
      seoDescription: cleanText(parsed.seoDescription, 500),
      keywords: cleanStringArray(parsed.keywords, 20),
      factChecks: cleanStringArray(parsed.factChecks, 30),
      unresolvedPoints: cleanStringArray(parsed.unresolvedPoints, 30),
      confidenceNotes: cleanStringArray(parsed.confidenceNotes, 20),
    };

    if (!draft.title || !draft.summary || !draft.content) {
      throw new Error(
        "المسودة الناتجة ناقصة ولا يمكن عرضها كخبر متكامل."
      );
    }

    return NextResponse.json({
      success: true,
      saved: false,
      published: false,
      draft,
      research: researchText,
      sources: researchSources,
      researchFallback,
      reviewRequired: true,
    });
  } catch (error) {
    console.error("News Writer error:", error);

    const message = error instanceof Error ? error.message : "";

    const quotaExceeded =
      /429|resource_exhausted|quota|rate.?limit|too many requests/i.test(
        message
      );

    return NextResponse.json(
      {
        error: quotaExceeded
          ? "وصلت جميع محاولات خدمة الذكاء الاصطناعي إلى حد الاستخدام المتاح حالياً. لم تُنشأ مسودة. حاول مجدداً لاحقاً."
          : message || "حدث خطأ أثناء إعداد مسودة الخبر.",
      },
      { status: quotaExceeded ? 429 : 500 }
    );
  }
}
