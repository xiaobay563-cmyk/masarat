export const serviceCatalog=[
 {
  "code": "A01",
  "title": "مدرس خصوصي",
  "description": "فردي أو مجموعة؛ حضوري أو رابط جلسة خارجي؛ باقات مواعيد.",
  "phase": "أ",
  "kind": "aoun",
  "fields": [
   {
    "key": "subject",
    "label": "المادة",
    "type": "text",
    "options": []
   },
   {
    "key": "level",
    "label": "المستوى",
    "type": "text",
    "options": []
   },
   {
    "key": "mode",
    "label": "طريقة اللقاء",
    "type": "select",
    "options": [
     "حضوري",
     "عن بعد"
    ]
   },
   {
    "key": "duration",
    "label": "المدة بالدقائق",
    "type": "number",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "A02",
  "title": "طباعة وتجليد",
  "description": "ملفات وألوان وحجم ووجه/وجهين ونسخ ومعاينة سعر.",
  "phase": "أ",
  "kind": "aoun",
  "fields": [
   {
    "key": "documentId",
    "label": "مرجع المستند",
    "type": "document",
    "options": []
   },
   {
    "key": "paper",
    "label": "حجم الورق",
    "type": "select",
    "options": [
     "A4",
     "A3"
    ]
   },
   {
    "key": "color",
    "label": "الألوان",
    "type": "select",
    "options": [
     "ملون",
     "أبيض وأسود"
    ]
   },
   {
    "key": "sides",
    "label": "الأوجه",
    "type": "select",
    "options": [
     "وجه",
     "وجهان"
    ]
   },
   {
    "key": "copies",
    "label": "عدد النسخ",
    "type": "number",
    "options": []
   },
   {
    "key": "pages",
    "label": "عدد الصفحات",
    "type": "number",
    "options": []
   },
   {
    "key": "binding",
    "label": "التجليد",
    "type": "select",
    "options": [
     "بدون",
     "حلزوني",
     "حراري"
    ]
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "A03",
  "title": "قرطاسية ومستلزمات",
  "description": "أدوات مدرسية وفنية وعلمية وحقائب مع مخزون.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "items",
    "label": "الأصناف والكميات",
    "type": "text",
    "options": []
   },
   {
    "key": "delivery",
    "label": "الاستلام",
    "type": "select",
    "options": [
     "من المتجر",
     "توصيل"
    ]
   }
  ],
  "delivery": false,
  "stock": true,
  "asset": false
 },
 {
  "code": "A04",
  "title": "كتب ومستلزمات مستعملة",
  "description": "حالة السلعة وصورها وملكيتها ونقطة تسليم.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "item",
    "label": "السلعة المطلوبة",
    "type": "text",
    "options": []
   },
   {
    "key": "condition",
    "label": "الحالة المقبولة",
    "type": "select",
    "options": [
     "ممتازة",
     "جيدة",
     "مقبولة"
    ]
   }
  ],
  "delivery": false,
  "stock": true,
  "asset": false
 },
 {
  "code": "A05",
  "title": "زي مدرسي وخياطة",
  "description": "مقاسات وتعديل وطباعة أسماء وسياسة استبدال.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "size",
    "label": "المقاس",
    "type": "text",
    "options": []
   },
   {
    "key": "alterations",
    "label": "التعديلات المطلوبة",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": true,
  "asset": false
 },
 {
  "code": "A06",
  "title": "تأجير أجهزة",
  "description": "حاسوب أو حاسبة أو جهاز عرض؛ مدة وتأمين تلف.",
  "phase": "ج",
  "kind": "aoun",
  "fields": [
   {
    "key": "equipment",
    "label": "نوع الجهاز",
    "type": "text",
    "options": []
   },
   {
    "key": "returnCondition",
    "label": "شروط الإعادة المتفق عليها",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": true
 },
 {
  "code": "A07",
  "title": "صيانة أجهزة",
  "description": "تشخيص وموافقة على السعر وتسليم وإثبات حالة.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "device",
    "label": "نوع الجهاز",
    "type": "text",
    "options": []
   },
   {
    "key": "symptoms",
    "label": "وصف العطل",
    "type": "text",
    "options": []
   },
   {
    "key": "condition",
    "label": "الحالة عند التسليم",
    "type": "text",
    "options": []
   }
  ],
  "delivery": true,
  "stock": false,
  "asset": false
 },
 {
  "code": "A08",
  "title": "دعم تقني",
  "description": "إعداد جهاز أو برنامج مرخص أو اتصال؛ حضوري أو بعيد.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "device",
    "label": "الجهاز أو النظام",
    "type": "text",
    "options": []
   },
   {
    "key": "scope",
    "label": "نطاق الدعم",
    "type": "text",
    "options": []
   },
   {
    "key": "mode",
    "label": "الطريقة",
    "type": "select",
    "options": [
     "حضوري",
     "عن بعد"
    ]
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "A09",
  "title": "ترجمة وتدقيق",
  "description": "مستندات عامة وسير ذاتية؛ تقدير كلمات وموعد تسليم.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "documentId",
    "label": "مرجع المستند",
    "type": "document",
    "options": []
   },
   {
    "key": "language",
    "label": "لغة المصدر والهدف",
    "type": "text",
    "options": []
   },
   {
    "key": "words",
    "label": "عدد الكلمات",
    "type": "number",
    "options": []
   },
   {
    "key": "scope",
    "label": "النطاق",
    "type": "select",
    "options": [
     "ترجمة",
     "تدقيق"
    ]
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "A10",
  "title": "تصوير ومسح مستندات",
  "description": "صور شخصية ومسح ورق ورقمنة وحذف ملفات بعد التنفيذ.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "service",
    "label": "الخدمة",
    "type": "select",
    "options": [
     "تصوير شخصي",
     "مسح مستندات"
    ]
   },
   {
    "key": "pages",
    "label": "العدد",
    "type": "number",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "A11",
  "title": "حجز قاعة أو مساحة",
  "description": "غرفة اجتماع أو مذاكرة أو مساحة عمل وفق التوافر.",
  "phase": "ج",
  "kind": "aoun",
  "fields": [
   {
    "key": "space",
    "label": "نوع المساحة",
    "type": "text",
    "options": []
   },
   {
    "key": "attendees",
    "label": "عدد الحاضرين",
    "type": "number",
    "options": []
   },
   {
    "key": "equipment",
    "label": "التجهيزات",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "A12",
  "title": "استلام وإرسال أغراض",
  "description": "طرد صغير أو مستند أو مستلزمات، مع فئات محظورة.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "contents",
    "label": "محتويات الطرد",
    "type": "text",
    "options": []
   },
   {
    "key": "pickupAddress",
    "label": "عنوان الاستلام",
    "type": "text",
    "options": []
   },
   {
    "key": "returnAddress",
    "label": "عنوان التسليم",
    "type": "text",
    "options": []
   },
   {
    "key": "recipient",
    "label": "اسم المستلم",
    "type": "text",
    "options": []
   }
  ],
  "delivery": true,
  "stock": false,
  "asset": false
 },
 {
  "code": "A13",
  "title": "وجبات فردية",
  "description": "قائمة وأسعار ومكونات ومعلومات حساسية من المزود.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "meal",
    "label": "الوجبة",
    "type": "text",
    "options": []
   },
   {
    "key": "allergens",
    "label": "متطلبات الحساسية أو لا يوجد",
    "type": "text",
    "options": []
   },
   {
    "key": "address",
    "label": "عنوان الاستلام",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": true,
  "asset": false
 },
 {
  "code": "A14",
  "title": "اشتراك وجبات",
  "description": "أيام ووجبات ونقاط استلام وإيقاف مؤقت.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "plan",
    "label": "خطة الوجبات",
    "type": "text",
    "options": []
   },
   {
    "key": "days",
    "label": "أيام الاستلام",
    "type": "text",
    "options": []
   },
   {
    "key": "allergens",
    "label": "متطلبات الحساسية أو لا يوجد",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "A15",
  "title": "بقالة ومستلزمات يومية",
  "description": "مخزون وبدائل يوافق عليها العميل وحد أعلى للزيادة.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "items",
    "label": "الأصناف والكميات",
    "type": "text",
    "options": []
   },
   {
    "key": "substitutions",
    "label": "البدائل",
    "type": "select",
    "options": [
     "لا بدائل",
     "موافقة مسبقة فقط"
    ]
   }
  ],
  "delivery": false,
  "stock": true,
  "asset": false
 },
 {
  "code": "A16",
  "title": "غسيل وكي",
  "description": "عدّ القطع وحالتها وموعد استلام وإعادة وشكوى تلف.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "pieces",
    "label": "عدد القطع",
    "type": "number",
    "options": []
   },
   {
    "key": "condition",
    "label": "حالة القطع",
    "type": "text",
    "options": []
   },
   {
    "key": "pickupAddress",
    "label": "عنوان الاستلام",
    "type": "text",
    "options": []
   },
   {
    "key": "returnAddress",
    "label": "عنوان الإعادة",
    "type": "text",
    "options": []
   }
  ],
  "delivery": true,
  "stock": false,
  "asset": false
 },
 {
  "code": "A17",
  "title": "تنظيف",
  "description": "نوع المكان ومساحته ومدة الخدمة والمواد المطلوبة.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "space",
    "label": "نوع المكان",
    "type": "text",
    "options": []
   },
   {
    "key": "area",
    "label": "المساحة بالمتر",
    "type": "number",
    "options": []
   },
   {
    "key": "materials",
    "label": "المواد",
    "type": "select",
    "options": [
     "من المزود",
     "من العميل"
    ]
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "A18",
  "title": "صيانة منزلية",
  "description": "كهرباء وسباكة وتكييف؛ تشخيص واعتماد تكلفة إضافية.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "trade",
    "label": "التخصص",
    "type": "select",
    "options": [
     "كهرباء",
     "سباكة",
     "تكييف"
    ]
   },
   {
    "key": "symptoms",
    "label": "وصف المشكلة",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "A19",
  "title": "نقل وتركيب أثاث",
  "description": "حجم الأغراض والطوابق والمصعد وفك وتركيب ومسؤولية التلف.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "items",
    "label": "جرد الأغراض",
    "type": "text",
    "options": []
   },
   {
    "key": "floors",
    "label": "الطابق",
    "type": "number",
    "options": []
   },
   {
    "key": "lift",
    "label": "مصعد",
    "type": "select",
    "options": [
     "نعم",
     "لا"
    ]
   },
   {
    "key": "assembly",
    "label": "الفك والتركيب",
    "type": "text",
    "options": []
   }
  ],
  "delivery": true,
  "stock": false,
  "asset": false
 },
 {
  "code": "A20",
  "title": "تخزين مؤقت",
  "description": "حجم ومدة وجرد وصور وتسليم واسترداد الأغراض.",
  "phase": "ج",
  "kind": "aoun",
  "fields": [
   {
    "key": "volume",
    "label": "حجم التخزين",
    "type": "text",
    "options": []
   },
   {
    "key": "inventory",
    "label": "جرد الأغراض",
    "type": "text",
    "options": []
   },
   {
    "key": "returnAddress",
    "label": "عنوان الاسترداد",
    "type": "text",
    "options": []
   }
  ],
  "delivery": true,
  "stock": false,
  "asset": true
 },
 {
  "code": "A21",
  "title": "مزايا وخصومات",
  "description": "عروض حقيقية بشروط وتاريخ صلاحية وتحقق أهلية.",
  "phase": "ب",
  "kind": "aoun",
  "fields": [
   {
    "key": "offerCode",
    "label": "رمز العرض",
    "type": "text",
    "options": []
   },
   {
    "key": "eligibility",
    "label": "إثبات الأهلية غير الحساس",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "A22",
  "title": "أنشطة ورياضة",
  "description": "حجز منشأة أو نشاط من مزود معتمد وموافقة للقاصر.",
  "phase": "ج",
  "kind": "aoun",
  "fields": [
   {
    "key": "activity",
    "label": "النشاط",
    "type": "text",
    "options": []
   },
   {
    "key": "attendees",
    "label": "عدد المشاركين",
    "type": "number",
    "options": []
   },
   {
    "key": "access",
    "label": "متطلبات الوصول",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "A23",
  "title": "فرص عمل مرن",
  "description": "فرص معلنة للبالغين وتحقق صاحب العمل وآلية بلاغ.",
  "phase": "ج",
  "kind": "aoun",
  "fields": [
   {
    "key": "opportunity",
    "label": "مرجع الفرصة",
    "type": "text",
    "options": []
   },
   {
    "key": "availability",
    "label": "أوقات التفرغ",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "A24",
  "title": "مواعيد دعم متخصص",
  "description": "إحالة لحجز لدى جهات مرخصة عند الحاجة؛ دون ملف صحي.",
  "phase": "ج",
  "kind": "aoun",
  "fields": [
   {
    "key": "provider",
    "label": "الجهة المرخصة",
    "type": "text",
    "options": []
   },
   {
    "key": "appointment",
    "label": "نوع الموعد العام دون بيانات صحية",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D01",
  "title": "اشتراك مدرسي",
  "description": "ذهاب وعودة أو اتجاه واحد؛ أيام محددة؛ ولي أمر؛ صعود وتسليم.",
  "phase": "أ",
  "kind": "darb",
  "fields": [
   {
    "key": "institution",
    "label": "المدرسة",
    "type": "text",
    "options": []
   },
   {
    "key": "direction",
    "label": "الاتجاه",
    "type": "select",
    "options": [
     "ذهاب",
     "عودة",
     "ذهاب وعودة"
    ]
   },
   {
    "key": "days",
    "label": "أيام الحضور",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D02",
  "title": "نقل جامعي متكرر",
  "description": "منزل أو سكن إلى المؤسسة؛ اشتراك حسب أيام الحضور.",
  "phase": "أ",
  "kind": "darb",
  "fields": [
   {
    "key": "institution",
    "label": "الجامعة",
    "type": "text",
    "options": []
   },
   {
    "key": "days",
    "label": "أيام الحضور",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D03",
  "title": "نقل المعلمين",
  "description": "رحلة منتظمة فردية أو مشتركة حسب الوقت والمسار.",
  "phase": "أ",
  "kind": "darb",
  "fields": [
   {
    "key": "institution",
    "label": "جهة العمل",
    "type": "text",
    "options": []
   },
   {
    "key": "days",
    "label": "أيام الحضور",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D04",
  "title": "رحلة مجدولة",
  "description": "موعد مسبق وركاب ومقاعد ونقطة لقاء واضحة.",
  "phase": "أ",
  "kind": "darb",
  "fields": [
   {
    "key": "meeting",
    "label": "تعليمات نقطة اللقاء",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D05",
  "title": "رحلة فورية",
  "description": "مطابقة مع سائق مؤهل متاح وتقدير وصول وسعر.",
  "phase": "ب",
  "kind": "darb",
  "fields": [
   {
    "key": "meeting",
    "label": "نقطة اللقاء",
    "type": "text",
    "options": []
   },
   {
    "key": "access",
    "label": "متطلبات الوصول",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D06",
  "title": "مقعد على خط ثابت",
  "description": "عرض محطات وأوقات ومقاعد وتذكرة لكل رحلة.",
  "phase": "أ",
  "kind": "darb",
  "fields": [
   {
    "key": "route",
    "label": "الخط",
    "type": "text",
    "options": []
   },
   {
    "key": "station",
    "label": "المحطة",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D07",
  "title": "نقل بين الولايات",
  "description": "ذهاب أسبوعي أو نهاية فصل؛ نقاط تجمع وأمتعة.",
  "phase": "ب",
  "kind": "darb",
  "fields": [
   {
    "key": "luggage",
    "label": "الأمتعة",
    "type": "text",
    "options": []
   },
   {
    "key": "station",
    "label": "نقطة التجمع",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D08",
  "title": "تنقل للمطار والمحطات",
  "description": "حجز بوقت مرجعي ومهلة انتظار وأمتعة؛ عبر مشغل مؤهل.",
  "phase": "ب",
  "kind": "darb",
  "fields": [
   {
    "key": "reference",
    "label": "مرجع الرحلة",
    "type": "text",
    "options": []
   },
   {
    "key": "waiting",
    "label": "مهلة الانتظار بالدقائق",
    "type": "number",
    "options": []
   },
   {
    "key": "luggage",
    "label": "الأمتعة",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D09",
  "title": "نقل جماعي للأنشطة",
  "description": "حافلة ومشرف وقائمة ركاب وموافقة الجهة أو ولي الأمر.",
  "phase": "ب",
  "kind": "darb",
  "fields": [
   {
    "key": "supervisor",
    "label": "المشرف",
    "type": "text",
    "options": []
   },
   {
    "key": "institution",
    "label": "الجهة",
    "type": "text",
    "options": []
   },
   {
    "key": "roster",
    "label": "مرجع قائمة الركاب",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D10",
  "title": "مركبة مهيأة",
  "description": "متطلبات وصول وسعة مناسبة ومساعدة متفق عليها مسبقًا.",
  "phase": "أ حسب التوافر",
  "kind": "darb",
  "fields": [
   {
    "key": "access",
    "label": "متطلبات التهيئة",
    "type": "text",
    "options": []
   },
   {
    "key": "assistance",
    "label": "المساعدة المتفق عليها",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D11",
  "title": "نقل لجلسة أو خدمة",
  "description": "رحلة مرتبطة بموعد عون أو معاينة سكن مع حجز مستقل.",
  "phase": "ب",
  "kind": "darb",
  "fields": [
   {
    "key": "linkedOrder",
    "label": "مرجع الموعد المرتبط",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D12",
  "title": "توصيل أغراض",
  "description": "استلام وتسليم وإثبات؛ نوع مركبة وسائق مصرح له بالمهمة.",
  "phase": "ب",
  "kind": "darb",
  "fields": [
   {
    "key": "contents",
    "label": "محتويات الشحنة",
    "type": "text",
    "options": []
   },
   {
    "key": "recipient",
    "label": "اسم المستلم",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "D13",
  "title": "نقل مؤسسي",
  "description": "مجموعات ومشرفون وفوترة تعاقدية ولوحة تشغيل للمؤسسة.",
  "phase": "ج",
  "kind": "darb",
  "fields": [
   {
    "key": "institution",
    "label": "المؤسسة",
    "type": "text",
    "options": []
   },
   {
    "key": "supervisor",
    "label": "المشرف",
    "type": "text",
    "options": []
   },
   {
    "key": "agreement",
    "label": "مرجع الاتفاق",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S01",
  "title": "اكتشاف سكن موثق",
  "description": "قائمة وخريطة وصور وتكلفة وتوافر وجهة مؤهلة.",
  "phase": "أ",
  "kind": "sakani",
  "fields": [
   {
    "key": "unitType",
    "label": "نوع الوحدة",
    "type": "text",
    "options": []
   },
   {
    "key": "utilities",
    "label": "المرافق المطلوبة",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S02",
  "title": "غرفة أو سرير مشترك",
  "description": "المخزون على مستوى السرير والغرفة، لا عدد إعلانات فقط.",
  "phase": "أ",
  "kind": "sakani",
  "fields": [
   {
    "key": "unitType",
    "label": "نوع الوحدة",
    "type": "select",
    "options": [
     "سرير",
     "غرفة"
    ]
   },
   {
    "key": "occupants",
    "label": "عدد السكان",
    "type": "number",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S03",
  "title": "شقة أو استوديو",
  "description": "مفروش أو غير مفروش؛ سكن طالب أو معلم وفق أهلية العرض.",
  "phase": "أ",
  "kind": "sakani",
  "fields": [
   {
    "key": "furnished",
    "label": "التأثيث",
    "type": "select",
    "options": [
     "مفروش",
     "غير مفروش"
    ]
   },
   {
    "key": "occupants",
    "label": "عدد السكان",
    "type": "number",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S04",
  "title": "سكن قصير المدة",
  "description": "امتحانات أو تدريب أو انتقال؛ عبر مزود مرخص للفئة.",
  "phase": "ج",
  "kind": "sakani",
  "fields": [
   {
    "key": "purpose",
    "label": "سبب الإقامة",
    "type": "text",
    "options": []
   },
   {
    "key": "occupants",
    "label": "عدد السكان",
    "type": "number",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S05",
  "title": "مطابقة شريك سكن",
  "description": "تفضيلات نمط العيش والميزانية وموافقة تبادل البيانات.",
  "phase": "ب للبالغين",
  "kind": "sakani",
  "fields": [
   {
    "key": "preferences",
    "label": "تفضيلات السكن دون معلومات حساسة",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S06",
  "title": "معاينة السكن",
  "description": "موعد حضوري أو افتراضي ورسالة تأكيد وموقع مناسب.",
  "phase": "أ",
  "kind": "sakani",
  "fields": [
   {
    "key": "mode",
    "label": "طريقة المعاينة",
    "type": "select",
    "options": [
     "حضوري",
     "افتراضي"
    ]
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S07",
  "title": "طلب الحجز والعقد",
  "description": "طلب وقبول ومراجعة الشروط وإرفاق نسخة العقد.",
  "phase": "أ للطلب؛ ب للعقد الرقمي",
  "kind": "sakani",
  "fields": [
   {
    "key": "agreement",
    "label": "مرجع الاتفاق",
    "type": "text",
    "options": []
   },
   {
    "key": "occupants",
    "label": "عدد السكان",
    "type": "number",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S08",
  "title": "إيجار وتأمين وفواتير",
  "description": "تفصيل المشمولات والوديعة ومواعيد السداد وسجل مستحقات.",
  "phase": "أ للعرض؛ ب للتحصيل",
  "kind": "sakani",
  "fields": [
   {
    "key": "period",
    "label": "فترة الإيجار",
    "type": "text",
    "options": []
   },
   {
    "key": "utilities",
    "label": "المرافق المشمولة",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S09",
  "title": "دخول وخروج",
  "description": "جرد وصور وقراءات وخطاب تسليم وملاحظات الطرفين.",
  "phase": "ب",
  "kind": "sakani",
  "fields": [
   {
    "key": "inventory",
    "label": "جرد الأغراض",
    "type": "text",
    "options": []
   },
   {
    "key": "readings",
    "label": "قراءات العدادات",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S10",
  "title": "صيانة وشكاوى سكن",
  "description": "تذكرة وأولوية ومسؤول دفع وموعد وتوثيق الإغلاق.",
  "phase": "أ",
  "kind": "sakani",
  "fields": [
   {
    "key": "issue",
    "label": "وصف العطل",
    "type": "text",
    "options": []
   },
   {
    "key": "responsibility",
    "label": "مسؤول الدفع",
    "type": "select",
    "options": [
     "المالك",
     "يحتاج اتفاقًا"
    ]
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S11",
  "title": "تجديد أو انتقال",
  "description": "تنبيه انتهاء وطلب تجديد أو تغيير وحدة وتصفية مستحقات.",
  "phase": "ب",
  "kind": "sakani",
  "fields": [
   {
    "key": "action",
    "label": "الطلب",
    "type": "select",
    "options": [
     "تجديد",
     "انتقال"
    ]
   },
   {
    "key": "unit",
    "label": "الوحدة المطلوبة",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S12",
  "title": "نقل مرتبط بالسكن",
  "description": "إظهار خطوط درب القريبة ومقارنة تكلفة السكن والنقل.",
  "phase": "أ بعرض منفصل",
  "kind": "sakani",
  "fields": [
   {
    "key": "institution",
    "label": "المؤسسة",
    "type": "text",
    "options": []
   },
   {
    "key": "days",
    "label": "أيام النقل",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S13",
  "title": "خدمات وتجهيز السكن",
  "description": "اختصارات غسيل وتنظيف وأثاث ووجبات من عون.",
  "phase": "ب",
  "kind": "sakani",
  "fields": [
   {
    "key": "services",
    "label": "الخدمات المطلوبة",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 },
 {
  "code": "S14",
  "title": "قوائم انتظار وإدارة إشغال",
  "description": "سعة وتوافر وحظر مؤقت ووحدات تحت الصيانة.",
  "phase": "أ",
  "kind": "sakani",
  "fields": [
   {
    "key": "unitType",
    "label": "نوع الوحدة",
    "type": "text",
    "options": []
   },
   {
    "key": "preferences",
    "label": "متطلبات الإشغال",
    "type": "text",
    "options": []
   }
  ],
  "delivery": false,
  "stock": false,
  "asset": false
 }
];
export function validateServiceDetails(s,a,listing,details,check){
 const spec=serviceCatalog.find(x=>x.code===listing.serviceCode);if(!spec)return null;
 check(s.servicePolicies?.some(p=>p.code===spec.code&&p.enabled&&p.providerId===listing.providerId),'service-not-authorized');
 if(['A23','A24','S05'].includes(spec.code))check(a.adult===true,'adult-required');
 check(details&&typeof details==='object'&&!Array.isArray(details),'service-details-required');const output={};
 for(const field of spec.fields){const value=details[field.key];if(field.type==='number'){check(Number.isSafeInteger(value)&&value>=1&&value<=100000,'invalid-service-details');output[field.key]=value;}else{check(typeof value==='string'&&value.trim().length>0&&value.length<=1000,'invalid-service-details');if(field.type==='select')check(field.options.includes(value),'invalid-service-details');if(field.type==='document')check(s.documents.some(d=>d.id===value&&d.ownerId===a.id&&['approved_demo','approved'].includes(d.status)&&(spec.code!=='A02'||d.purpose==='printing')),'document-not-cleared');output[field.key]=value.trim();}}
 return output;
}
