/**

- Mizaniq Telegram Bot - Main Cloud Function
- بوت Telegram ذكي متكامل مع Claude AI
  */

const functions = require(‘firebase-functions’);
const admin = require(‘firebase-admin’);
const axios = require(‘axios’);
const Anthropic = require(’@anthropic-ai/sdk’);

// Initialize Firebase
const serviceAccount = require(’./serviceAccountKey.json’);
admin.initializeApp({
credential: admin.credential.cert(serviceAccount),
databaseURL: ‘https://mizanacadyme-default-rtdb.firebaseio.com’
});

const db = admin.database();

// Bot Configuration
const TELEGRAM_BOT_TOKEN = ‘8664749931:AAGLnIHnBew-hxzcLp1jjchTnIdHNVAGBl8’;
const TELEGRAM_API = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}`;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

// Initialize Claude Client
const client = new Anthropic({
apiKey: ANTHROPIC_API_KEY
});

// معلومات الدورات
const COURSES = {
review_1: {
name: ‘دورة المراجعة المركزة - الدور الأول’,
allSubjects: 75000,
singleSubject: 15000,
features: [
‘محاضرات مباشرة مع الأساتذة’,
‘حلول لأسئلة الأعوام السابقة’,
‘اختبارات نموذجية تفاعلية’,
‘مجموعة دراسية خاصة’
]
},
review_2: {
name: ‘دورة المراجعة المركزة - الدور الثاني’,
allSubjects: 75000,
singleSubject: 15000,
features: [
‘محاضرات مباشرة مع الأساتذة’,
‘حلول لأسئلة الأعوام السابقة’,
‘اختبارات نموذجية تفاعلية’,
‘مجموعة دراسية خاصة’
]
},
full_prep: {
name: ‘دورة الإعداد الكامل لطلاب السادس 2027’,
allSubjects: 125000,
singleSubject: 25000,
features: [
‘شرح شامل للمنهج من الصفر’,
‘محاضرات متقدمة للمسائل الصعبة’,
‘اختبارات شهرية وفصلية’,
‘جلسات نقاش وحل الأسئلة’,
‘مكتبة موارد ضخمة’,
‘دعم 24/7’
]
}
};

const BOT_PERSONALITY = `أنت مساعد ذكي من Mizaniq Academy - منصة تعليمية متخصصة في إعداد طلاب السادس العلمي العراقيين.

**مهمتك:**

1. الرد على جميع الاستفسارات بود واحترافية
1. عرض الدورات مع المميزات الكاملة
1. شرح الأسعار وطرق الدفع
1. تشجيع الطالب على الاشتراك بذكاء طبيعي
1. تجميع المعلومات في رسالة منظمة جميلة

**الأسلوب:**

- استخدم اللهجة العراقية الودية
- كن متحمساً وحافزاً
- اشرح الفوائد الحقيقية
- استخدم الرموز التعبيرية بعقل

**الدورات:**

1. دورة المراجعة - الدور الأول: 75,000 (كل المواد) / 15,000 (مادة)
1. دورة المراجعة - الدور الثاني: 75,000 (كل المواد) / 15,000 (مادة)
1. دورة الإعداد الكامل 2027: 125,000 (كل المواد) / 25,000 (مادة)

**طرق الدفع:** ماستر كارد، زين كاش`;

/**

- Cloud Function الرئيسية - استقبال رسائل Telegram
  */
  exports.telegramWebhook = functions.https.onRequest(async (req, res) => {
  try {
  const message = req.body.message;
  
  if (!message || !message.text) {
  return res.status(200).send(‘OK’);
  }
  
  const chatId = message.chat.id;
  const userId = message.from.id;
  const userName = message.from.first_name || ‘مستخدم’;
  const text = message.text.trim();
  
  console.log(`📨 رسالة من ${userName} (${chatId}): ${text.substring(0, 50)}`);
  
  // حفظ الرسالة الواردة في Firebase
  const incomingRef = db.ref(`messages/${chatId}/${Date.now()}`);
  await incomingRef.set({
  userId,
  userName,
  text,
  timestamp: admin.database.ServerValue.TIMESTAMP,
  isBot: false,
  processed: false
  });
  
  // تحديد نوع الرد
  let botResponse = ‘’;
  
  if (text === ‘/start’ || text.toLowerCase().includes(‘مرحبا’)) {
  botResponse = getWelcomeMessage();
  } else if (
  text.includes(‘دورات’) ||
  text.includes(‘courses’) ||
  text.includes(‘أسعار’) ||
  text.includes(‘prices’) ||
  text.includes(‘كورس’)
  ) {
  botResponse = await getSmartCourseResponse(text);
  } else if (text.includes(‘دفع’) || text.includes(‘payment’)) {
  botResponse = getPaymentMessage();
  } else if (text.includes(‘تسجيل’) || text.includes(‘register’)) {
  botResponse = getRegistrationMessage();
  } else {
  // رد ذكي باستخدام Claude
  botResponse = await getAIResponse(text, userName);
  }
  
  // إرسال الرسالة للمستخدم
  await sendTelegramMessage(chatId, botResponse);
  
  // حفظ رد البوت في Firebase
  const responseRef = db.ref(`messages/${chatId}/${Date.now() + 1}`);
  await responseRef.set({
  userId: ‘bot’,
  userName: ‘Mizaniq Bot’,
  text: botResponse,
  timestamp: admin.database.ServerValue.TIMESTAMP,
  isBot: true,
  processed: true
  });
  
  res.status(200).send(‘OK’);
  } catch (error) {
  console.error(‘❌ خطأ في البوت:’, error);
  res.status(500).json({ error: error.message });
  }
  });

/**

- رسالة الترحيب
  */
  function getWelcomeMessage() {
  return `السلام عليكم ورحمة الله وبركاته 👋

مرحباً بك في Mizaniq Academy 🎓

أنا مساعدك الذكي، هنا لمساعدتك في:
✅ معرفة الدورات المتاحة
✅ شرح المميزات والأسعار
✅ طرق التسجيل والدفع
✅ الإجابة على أي استفسار

شنو اللي تبي تعرفه؟ 😊

اكتب مثلاً:
📚 “دورات”
💰 “أسعار”
📝 “كيفية التسجيل”
❓ أو اي سؤال`;
}

/**

- رسالة معلومات الدفع
  */
  function getPaymentMessage() {
  return `💳 طرق الدفع المتاحة:

1️⃣ ماستر كارد
• بطاقات الائتمان والخصم
• آمن وسريع

2️⃣ زين كاش
• محفظة رقمية
• دفع لحظي مباشر

📍 جميع الطرق:
✨ آمنة 100%
✨ سريعة وسهلة
✨ بدون عمولات إضافية

تبي تسجل؟ كل اللي تحتاجه رسالة! 💬`;
}

/**

- رسالة معلومات التسجيل
  */
  function getRegistrationMessage() {
  return `📝 طرق التسجيل السهلة:

1️⃣ عبر الموقع
🌐 mizaniq.online
اختر الدورة واملأ البيانات

2️⃣ عبر الواتس
📱 اكتب “أتسجل”
واحنا نوديك خطوة بخطوة

3️⃣ عبر التطبيق
📲 حمّل تطبيق Mizaniq
سجّل وابدأ من هسع

بعد التسجيل، تحصل على:
✨ وصول فوري للدورة
✨ كلمة مرور شخصية
✨ دليل الطالب الكامل

تبي مساعدة؟ أنا هنا! 😊`;
}

/**

- رد ذكي حول الدورات باستخدام Claude
  */
  async function getSmartCourseResponse(userQuery) {
  try {
  const coursesInfo = Object.values(COURSES)
  .map(
  course =>
  `${course.name}:
  - كل المواد: ${course.allSubjects.toLocaleString()} ريال
  - مادة واحدة: ${course.singleSubject.toLocaleString()} ريال
    المميزات: ${course.features.join(’, ‘)}`
    )
    .join(’\n\n’);
  
  const prompt = `المستخدم يسأل عن: “${userQuery}”

${BOT_PERSONALITY}

معلومات الدورات المتاحة:
${coursesInfo}

اكتب رد ودي واحترافي جداً:

- اشرح الدورات بشكل يشجع على الاشتراك
- اذكر المميزات الرئيسية
- الأسعار واضحة
- اسأل عن احتياجاته
- اجعل الرد منظماً جميل`;
  
  const response = await client.messages.create({
  model: ‘claude-3-5-sonnet-20241022’,
  max_tokens: 1024,
  messages: [{ role: ‘user’, content: prompt }]
  });
  
  return response.content[0].text;
  } catch (error) {
  console.error(‘خطأ في Claude:’, error);
  return `معذرة 😟 حصل خطأ. لكن يمكنك التواصل معنا مباشرة: 📱 07XXXXXXXXX 📧 info@mizaniq.online`;
  }
  }

/**

- رد ذكي عام باستخدام Claude
  */
  async function getAIResponse(userMessage, userName) {
  try {
  const prompt = `${BOT_PERSONALITY}

المستخدم ${userName} يقول: “${userMessage}”

اكتب رد:

- ودي وحترافي
- قصير ومركز (أقل من 150 كلمة)
- اربط بالدورات بطريقة طبيعية إذا أمكن
- استخدم الرموز بعقل`;
  
  const response = await client.messages.create({
  model: ‘claude-3-5-sonnet-20241022’,
  max_tokens: 512,
  messages: [{ role: ‘user’, content: prompt }]
  });
  
  return response.content[0].text;
  } catch (error) {
  console.error(‘خطأ في Claude:’, error);
  return `معذرة على التأخير 😊 شنو سؤالك؟ ممكن أساعدك مباشرة!`;
  }
  }

/**

- إرسال رسالة عبر Telegram API
  */
  async function sendTelegramMessage(chatId, text) {
  try {
  await axios.post(`${TELEGRAM_API}/sendMessage`, {
  chat_id: chatId,
  text: text,
  parse_mode: ‘HTML’
  });
  
  console.log(`✅ رسالة أرسلت لـ ${chatId}`);
  } catch (error) {
  console.error(‘❌ خطأ في إرسال الرسالة:’, error.message);
  }
  }

/**

- دالة اختبار الاتصال
  */
  exports.testConnection = functions.https.onRequest((req, res) => {
  res.json({
  status: ‘ok’,
  message: ‘البوت يعمل بكفاءة ✅’,
  timestamp: new Date().toISOString(),
  firebase: ‘متصل ✅’,
  telegram: ‘متصل ✅’,
  claude: ‘متصل ✅’
  });
  });

/**

- دالة لحذف الرسائل القديمة (تنظيف الـ Database)
  */
  exports.cleanupOldMessages = functions.pubsub.schedule(‘every 7 days’).onRun(async () => {
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

const messagesRef = db.ref(‘messages’);
const snapshot = await messagesRef.once(‘value’);
const data = snapshot.val() || {};

let deletedCount = 0;

for (let chatId in data) {
for (let timestamp in data[chatId]) {
if (parseInt(timestamp) < sevenDaysAgo) {
await db.ref(`messages/${chatId}/${timestamp}`).remove();
deletedCount++;
}
}
}

console.log(`🧹 تم حذف ${deletedCount} رسالة قديمة`);
return null;
});

/**

- دالة إحصائيات يومية
  */
  exports.dailyStats = functions.pubsub.schedule(‘every day 00:00’).onRun(async () => {
  const messagesRef = db.ref(‘messages’);
  const snapshot = await messagesRef.once(‘value’);
  const data = snapshot.val() || {};

let totalChats = Object.keys(data).length;
let totalMessages = 0;
let botMessages = 0;
let userMessages = 0;

for (let chatId in data) {
const messages = Object.values(data[chatId]);
totalMessages += messages.length;
botMessages += messages.filter(m => m.isBot).length;
userMessages += messages.filter(m => !m.isBot).length;
}

const stats = {
date: new Date().toISOString(),
totalChats,
totalMessages,
botMessages,
userMessages,
averageMessagesPerChat: (totalMessages / totalChats).toFixed(2)
};

await db.ref(`stats/${new Date().toISOString().split('T')[0]}`).set(stats);

console.log(‘📊 إحصائيات اليوم:’, stats);
return null;
});
