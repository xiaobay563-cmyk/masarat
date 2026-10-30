# بناء تطبيق مسارات العادي
المتطلبات التي استُخدمت: JDK 21، Gradle 8.14.3، Android SDK Platform 36 وBuild Tools 36.0.0، وتبعيات Capacitor المثبتة في mobile/package-lock.json.

1. من mobile شغل npm ci ثم npx cap sync android.
2. من جذر الحزمة شغل node tools/prepare-app.mjs. تأتي هذه الخطوة بعد sync وتحافظ على index.html كمدخل التطبيق العادي وتستبعد صفحات العرض القديمة.
3. عرّف ANDROID_HOME/JAVA_HOME أو local.properties بما يناسب جهازك.
4. من mobile/android شغل ./gradlew assembleDebug.
5. الملف في app/build/outputs/apk/debug/app-debug.apk. تحقق بواسطة apksigner verify --verbose.

النسخة موقعة بمفتاح تطوير مضمن للاختبار المحلي فقط. لا تستخدمه كتوقيع نشر تجاري. بناء إصدار متجر وهوية الإنتاج والتدقيق والتوقيع النهائي عمل منفصل. لا تُضمّن node_modules أو مفاتيح إنتاج أو local.properties الخاصة بجهاز البناء في تسليم المصدر.
