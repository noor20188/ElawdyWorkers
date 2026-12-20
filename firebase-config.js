// إعدادات Firebase — تتعبأ بعد ما نعمل المشروع في حساب جوجل بتاع نور.
// طول ما القيم دي فاضية، التطبيق بيشتغل في وضع تجريبي ببيانات محفوظة على الجهاز.

export const firebaseConfig = {
  apiKey: 'AIzaSyDgU1OFkxJ8HCmSObY-mJ2psWLQfQD5Xq4',
  authDomain: 'elawdy-workers.firebaseapp.com',
  projectId: 'elawdy-workers',
  storageBucket: 'elawdy-workers.firebasestorage.app',
  messagingSenderId: '437406504358',
  appId: '1:437406504358:web:64fe932a7402c720516b67'
};

export const IS_CONFIGURED = !String(firebaseConfig.apiKey).startsWith('PASTE');

// نطاق الإيميلات الوهمية لحسابات العمال (اسم المستخدم + النطاق = إيميل الدخول)
export const WORKER_EMAIL_DOMAIN = 'workers.elawdy.app';
