# تشغيل المساعد والترجمة على Groq

المزوّد الحالي **Groq**. ربط Grok السابق استُبدل، ومفاتيح XAI لا تُستخدم.
التصميم والصلاحيات والموافقة على مشاركة النص وحدود الطلبات محفوظة.

1. افتحي [Groq Console](https://console.groq.com/)، ثم
   [API Keys](https://console.groq.com/keys) وأنشئي مفتاحًا للمشروع.
2. ابدئي بخطة Free. لها حدود وليست استخدامًا غير محدود؛ راجعي
   [Limits](https://console.groq.com/docs/rate-limits) لحسابك. لا تحتاجي ترقية
   مدفوعة لمجرد تجربة الربط.
3. أضيفي المفتاح في `backend/.env` فقط:

```dotenv
AI_PROVIDER=groq
GROQ_API_KEY=YOUR_PRIVATE_GROQ_KEY
GROQ_MODEL=openai/gpt-oss-20b
AI_DAILY_REQUEST_LIMIT=20
```

النموذج المذكور موجود في قائمة Groq الحالية والخطة المجانية وقت المراجعة.
إذا لم يُتح لحسابك، اختاري معرف نموذج نصّي عادي متاح من لوحة Groq، دون
Compound/tools؛ التطبيق لا يستخدم بحثًا أو تنفيذ أدوات. لا تنقلي مفتاح XAI
إلى GROQ_API_KEY، ولا تضعي المفتاح في VITE_ أو React أو Git أو الشات.

4. من مجلد backend شغّلي:

```powershell
node scripts/check-ai-config.js
npm run dev
```

الفحص الأول يفحص الإعدادات دون اتصال خارجي. لاختبار طلب حقيقي واحد يستهلك
من حصتك، استخدمي `node scripts/check-ai-config.js --live`. لا يطبع المفتاح أو
محتوى الرد. لم تُختبر مكالمة Groq حقيقية بدون مفتاح منك.

5. افتحي المساعد، اقرئي التنبيه الصغير بأن الإرسال يشارك النص مع Groq، ثم
   أرسلي سؤالًا عامًا. لا يوجد مربع موافقة منفصل في التصميم الحالي.
الأسئلة الشائعة تظل جاهزة. ترجمة رسائل الأوردر تتم بطلب المستخدم بعد فحص
صلاحية المشارك؛ النص الأصلي يبقى ظاهرًا ولا يتغير في قاعدة البيانات.

الربط هو Chat Completions عبر
`https://api.groq.com/openai/v1/chat/completions` باستخدام messages و
max_completion_tokens=1000. لا يُرسل حقل store لأنه غير مدعوم لهذا endpoint.
يُعاد النص النهائي فقط؛ الرد الناقص أو استدعاء الأدوات أو الرد المشوّه يُرفض.
لا توجد إعادة طلب خارجية تلقائية، والمهلة 20 ثانية. يستمر مخزن الحدود
المشترك: 10/IP و20/حساب خلال 5 دقائق، إضافة إلى حد يومي متحرك للتطبيق.
حد التطبيق لا يستبدل حدود Groq وقد تُرجع الخدمة 429 قبل بلوغه.

المحادثة والترجمة لا تُحفظان بواسطة التطبيق، ولا تُرسل هوية الحساب أو
وثائقه أو ملفاته للمزوّد. لا نضمن انعدام كل الاحتفاظ لدى Groq: راجعي
Data Controls وسياسة البيانات قبل الاستخدام الفعلي. لا تُدرجي بيانات حساسة.

المراجع:
[Quickstart](https://console.groq.com/docs/quickstart)،
[API reference](https://console.groq.com/docs/api-reference)،
[Models](https://console.groq.com/docs/models)،
[Your Data](https://console.groq.com/docs/your-data).
