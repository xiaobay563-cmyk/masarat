# تثبيت مسارات على Namecheap — 0.19

تاريخ الإعداد: 3 نوفمبر 2026، بتوقيت سلطنة عُمان.

## ماذا تشتري؟

الخيار المقترح للبداية: **VPS Quasar**، أربعة أنوية و6 GB RAM و120 GB SSD، ونظام **Ubuntu 24.04 Blank**، وإدارة **User-Responsible** للحصول على root. لا تحتاج cPanel أو Webuzo لهذه الحزمة. هذا اختيار بداية للتجربة والربط، وليس ضمانًا لسعة مستخدمين محددة. Pulsar أقل تكلفة وموارده أقل؛ Quasar يمنح مساحة أوسع للتطوير والنسخ الاحتياطي.

المصادر الرسمية التي روجعت بتاريخ الإعداد:
- https://www.namecheap.com/hosting/vps/
- https://www.namecheap.com/support/knowledgebase/article.aspx/9979/2188/what-operating-systems-are-available-with-a-vpsdedicated-server/
- https://www.namecheap.com/support/knowledgebase/article.aspx/9304/48/what-vps-management-options-do-you-provide/

## حدود ما سيثبت

الحزمة تشغل خدمة Node.js 24، وقاعدة SQLite دائمة للحسابات والجلسات وسجل النشاط والإعلانات، ولوحة فعلية في `/server-console.html`، وواجهة التطبيق المحلية. Caddy يوفر نقطة الدخول HTTPS والحماية بكلمة مرور منفصلة لبيئة ما قبل الإطلاق. التسجيل العام مغلق.

**الحجوزات ومرفقات واجهة التطبيق لا تزال محلية في المتصفح. ليست هذه نسخة إنتاجية متعددة المستخدمين.** لا تخلط لوحة الخادم الجديدة بلوحة المحاكاة القديمة `/admin.html`. لا ترفع بيانات طلبة حقيقية قبل ربط الهوية والحجوزات والملفات والتحقق من الصلاحيات بين الأجهزة. OTP والدفع والخرائط الحية وواتساب غير متصلة. النسخ الموضحة هنا تخص قاعدة خادم الحسابات فقط، ولا تنسخ بيانات المتصفحات أو مرفقاتها.

## تجهيز الخادم

1. اختر النظام أعلاه أثناء الشراء واحصل على IP واسم مستخدم SSH وطريقة دخول بمفتاح. لا تحتاج إلى مشاركة كلمة مرور حساب Namecheap نفسه.
2. ثبّت Docker Engine وDocker Compose plugin بحسب تعليمات Ubuntu الرسمية: https://docs.docker.com/engine/install/ubuntu/ . تحقق بالأمرين `docker version` و`docker compose version`.
3. وجّه سجل A لنطاق فرعي مثل `staging.your-domain.com` إلى IP الخادم. أضف AAAA فقط إذا كان IPv6 مضبوطًا فعليًا.
4. اسمح بـ80 و443 TCP و443 UDP، وأبقِ SSH متاحًا لك. لا تفتح 8080 للعامة؛ Compose لا ينشره. راجع قواعد شبكة المزود، فمنافذ Docker المنشورة لا تعتمد فقط على قواعد UFW.
5. ضع المستودع في `/opt/masarat` باستخدام حساب GitHub مخول أو مفتاح Deploy Key للقراءة فقط. لا تضع token في عنوان Git أو في الملفات.

## أول تشغيل

من داخل `/opt/masarat`:

```bash
cp deploy/.env.example deploy/.env
chmod 600 deploy/.env
```

حرر `deploy/.env`: النطاق الحقيقي، بريد TLS، بريد الإدارة، وكلمة مرور إدارة فريدة لا تقل عن 20 حرفًا. كلمة مرور حاجز التجربة مستقلة عن كلمة مرور حساب الإدارة. لتوليد بصمتها دون وضع النص في سجل الأوامر:

```bash
docker run --rm -it caddy:2-alpine caddy hash-password
```

ضع البصمة في `STAGING_PASSWORD_HASH` بين علامتي اقتباس مفردتين كما في النموذج، للحفاظ على `$` دون تفسيره. الملفات السرية مستثناة من Git ومن سياق بناء Docker.

```bash
dc() { docker compose --env-file deploy/.env -f deploy/compose.yaml "$@"; }
dc config --quiet
dc build app
dc run --rm --no-deps app node deploy/preflight.mjs
dc run --rm --no-deps proxy caddy validate --config /etc/caddy/Caddyfile
dc up -d
dc ps
dc logs --tail=80 app proxy
```

لا تستخدم `docker compose config` دون `--quiet` عند مشاركة المخرجات، لأنه قد يعرض كلمات المرور. TLS يحتاج وصول النطاق إلى الخادم وإتاحة المنافذ؛ لا يمكن إثبات نجاح الشهادة قبل ذلك. توثيق Caddy: https://caddyserver.com/docs/automatic-https وhttps://caddyserver.com/docs/caddyfile/directives/basic_auth .

افتح `https://نطاقك/server-console.html`. سيطلب المتصفح حاجز التجربة أولًا، ثم تدخل حساب الإدارة الذي أعددته. اختبر حفظ إعلان كمسودة وإعادة تحميل الصفحة. أعد تشغيل الخدمة وتحقق من بقائه:

```bash
dc restart app
dc exec -T app node -e "fetch('http://127.0.0.1:8080/healthz').then(async r=>{console.log(await r.text());if(!r.ok)process.exit(1)})"
```

تغيير `ADMIN_PASSWORD` بعد إنشاء الحساب لا يغير كلمة مرور الحساب الموجود؛ هي قيمة إنشاء أولي. لا تحذف قاعدة البيانات لتغيير كلمة المرور. إعادة تعيين حساب الإدارة يجب أن تتم بإجراء مستقل ومدقق قبل استقبال مستخدمين حقيقيين.

## النسخ الاحتياطي والاستعادة

أنشئ مفتاحًا مرة واحدة فقط، واحفظ نسخة منه خارج الخادم في مكان آمن. فقد المفتاح يمنع الاستعادة؛ لا تحفظ المفتاح مع النسخ المشفرة في المكان نفسه.

```bash
umask 077
test ! -e deploy/backup.key && openssl rand -base64 32 > deploy/backup.key
bash deploy/backup.sh
```

تُحفظ نسخة AES-256-GCM في volume النسخ، وتنسخ إلى `deploy/backup-export/`. تخضع لقطة SQLite لفحص سلامة، وترتبط بيانات التاريخ والنطاق بالمصادقة المشفرة. انقل النسخ المشفرة دوريًا إلى تخزين خارج VPS؛ بقاء النسخ على القرص نفسه لا يحمي من فقد الخادم. راقب مساحة القرص وحدد الاحتفاظ وفق احتياجك؛ لا يحذف هذا الإصدار النسخ تلقائيًا.

لتفعيل جدولة كل 15 دقيقة بعد اختبار نسخة يدوية:

```bash
sudo cp deploy/masarat-backup.service deploy/masarat-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now masarat-backup.timer
sudo systemctl list-timers masarat-backup.timer
```

الفشل يظهر في `journalctl -u masarat-backup.service`. لا تعني الجدولة إثبات RPO/RTO تشغيليًا. اختبر الاستعادة إلى ملف جديد أولًا، دون استبدال القاعدة القائمة:

```bash
export BACKUP_KEY
IFS= read -r BACKUP_KEY < deploy/backup.key
dc exec -T -e BACKUP_KEY app node deploy/backup.mjs restore /backups/اسم-النسخة.backup.json /data/restore-check.sqlite
unset BACKUP_KEY
```

الوجهة يجب أن تكون جديدة؛ لن تستبدل الأداة قاعدة موجودة. التحويل إلى نسخة مستعادة يحتاج إيقاف الخدمة أولًا وضبط DB_PATH بعد التحقق، مع حفظ القاعدة الحالية. لا تستعد قاعدة أقدم أثناء استقبال كتابات جديدة.

## التحديث والرجوع

خذ نسخة مشفرة أولًا. احتفظ برقم commit الحالي وصورة Docker الحالية. اسحب الإصدار المعتمد فقط، ثم `dc build app` و`dc up -d` وافحص اللوحة والصحة. الرجوع للكود لا يستلزم تلقائيًا الرجوع بالبيانات؛ افحص توافق مخطط القاعدة. لا تستخدم `docker compose down -v` لأنه يحذف volumes البيانات. `dc down` وحده يبقيها.

## ما تم اختباره

اختبارات Node الأصلية: صحة HTTP، منع التسجيل العام، حساب الإدارة والصلاحيات، بقاء إعلان بعد إعادة تشغيل الخادم، إيقاف منظم، نسخة مشفرة واستعادة صحيحة، رفض مفتاح خاطئ وبيانات وصفية معدلة ومنع الاستبدال. اختبار Chromium: الدخول الحقيقي وحفظ إعلان وإعادة التحميل والملف والخروج بعرض 390px. Docker غير متاح في بيئة العمل الحالية؛ أُضيف فحص GitHub Actions مستقل للبناء وCaddy والإقلاع بحاوية وقرص دائم. نتيجة ذلك الفحص يجب التأكد منها قبل النشر. TLS وDNS وSSH على VPS لم تُختبر بعد لأنه لم يُشترَ أو يُربط بعد.

## البيانات اللازمة عند جاهزية الخادم

IP، النطاق الفرعي، نظام التشغيل، مستخدم SSH، وطريقة منح وصول بمفتاح مؤقت. لا ترسل كلمة مرور Namecheap أو أسرار الدفع داخل المحادثة. يتم ضبط الأسرار في بيئة الخادم المخصصة.
