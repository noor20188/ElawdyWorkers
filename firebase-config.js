// إعدادات Firebase — تتعبأ بعد ما نعمل المشروع في حساب جوجل بتاع نور.
// طول ما القيم دي فاضية، التطبيق بيشتغل في وضع تجريبي ببيانات محفوظة على الجهاز.

export const firebaseConfig = {
  apiKey: 'PASTE_API_KEY',
  authDomain: 'PASTE_PROJECT.firebaseapp.com',
  projectId: 'PASTE_PROJECT',
  storageBucket: 'PASTE_PROJECT.firebasestorage.app',
  messagingSenderId: 'PASTE_SENDER_ID',
  appId: 'PASTE_APP_ID'
};

export const IS_CONFIGURED = !String(firebaseConfig.apiKey).startsWith('PASTE');

// نطاق الإيميلات الوهمية لحسابات العمال (اسم المستخدم + النطاق = إيميل الدخول)
export const WORKER_EMAIL_DOMAIN = 'workers.elawdy.app';
