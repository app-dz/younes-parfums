/* البيانات الأولية: عدّل الأسماء والأسعار والصور من لوحة التحكم */
const DEFAULT_DATA = {
  settings: {
    brand: "Younes Parfum",
    tagline: "BOUTIQUE ONLINE DZ",
    topbar: "عطور أصلية بأسعار منافسة | توصيل إلى 69 ولاية | الدفع عند الاستلام",
    contact: "",
    telegram: "", whatsapp: "", tiktok: "", facebook: "", instagram: "https://www.instagram.com/younes.parfums/"
  },
  products: [
    { id: "p1", cat: "men",   type: "physical", action: "form", icon: "🧴", image: "images/p1.jpg", link: "", price: 1900, title: "عطر ذهبي فاخر", desc: "رائحة قوية وثابتة للمناسبات." },
    { id: "p2", cat: "men",   type: "physical", action: "form", icon: "🧴", image: "images/p2.jpg", link: "", price: 2390, title: "عطر رجالي ذهبي", desc: "حضور قوي وثبات طويل." },
    { id: "p3", cat: "unisex",type: "physical", action: "form", icon: "🧴", image: "images/p3.jpg", link: "", price: 2200, title: "عطر شرقي أنيق", desc: "لمسة شرقية دافئة تناسب كل الأوقات." },
    { id: "p4", cat: "packs", type: "pack",     action: "form", icon: "🎁", image: "images/p4.jpg", link: "", price: 2900, title: "باقة عطرين (ذهبي + أسود)", desc: "عرض الباقة بسعر مخفض بدل 5700 د.ج." },
    { id: "p5", cat: "packs", type: "pack",     action: "form", icon: "🎁", image: "images/p5.jpg", link: "", price: 3900, title: "باقة عطرين فاخرة", desc: "هدية جاهزة بعطرين مميزين." }
  ]
};
