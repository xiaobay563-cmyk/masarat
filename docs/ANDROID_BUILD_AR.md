# إعادة بناء نسخة المحكّمين
المتطلبات التي استُخدمت: JDK 21، Gradle 8.14.3، Android SDK Platform 36 وBuild Tools 36.0.0، وتبعيات Capacitor المثبتة في mobile/package-lock.json.

1. من mobile شغل npm ci ثم npx cap sync android.
2. من جذر الحزمة شغل node tools/prepare-judges.mjs. هذه الخطوة تأتي بعد sync حتى تبقى صفحة المحكمين هي البداية في أندرويد، وتُحفظ الواجهة الرئيسية باسم showcase.html.
3. عرّف ANDROID_HOME/JAVA_HOME أو local.properties بما يناسب جهازك.
4. من mobile/android شغل ./gradlew assembleDebug.
5. الملف في app/build/outputs/apk/debug/app-debug.apk. تحقق بواسطة apksigner verify --verbose.

النسخة موقعة بمفتاح تطوير مضمن لتكرار العرض فقط. لا تستخدمه كتوقيع نشر تجاري. بناء إصدار متجر وهوية الإنتاج والتدقيق والتوقيع النهائي عمل منفصل. لا تُضمّن node_modules أو مفاتيح إنتاج أو local.properties الخاصة بجهاز البناء في تسليم المصدر.
