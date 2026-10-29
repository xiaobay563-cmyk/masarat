# بناء نسخة العرض من المستودع

يتطلب البناء Node.js 24 وJava 21 وAndroid SDK 36. مسار GitHub Actions ينفذ الخطوات آليًا عند الدفع إلى main، ويمكن تشغيله يدويًا من Actions.

الأصول الثنائية محفوظة جزئيًا بصيغة Base64 في tools/binary-assets.json لتسهيل نقل المصدر؛ يجب استعادتها قبل البناء أو تشغيل نسخة الويب:

```sh
node tools/restore-assets.mjs
npm ci
node tools/prepare-vendor.mjs
node --test --test-concurrency=1 tests/*.test.mjs
npm run verify
cd mobile
npm ci
npx cap sync android
cd ..
node tools/prepare-judges.mjs
cd mobile/android
bash gradlew --no-daemon assembleDebug
```

الملف الناتج: mobile/android/app/build/outputs/apk/debug/app-debug.apk.

التوقيع تجريبي بمفتاح تطوير، وليس مفتاح نشر تجاري. اختبار المحاكي المرفق يتحقق من التثبيت وفتح التطبيق واستمرار العملية وظهور نافذة التطبيق؛ لا يثبت اكتمال جميع الوظائف أو اتصال الخدمات الخارجية.
