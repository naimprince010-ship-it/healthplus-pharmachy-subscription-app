type CategoryGuide = {
  catalogTerms: string[]
  heading: string
  title: string
  description: string
  guideHeading: string
  points: { title: string; text: string }[]
  source?: string
  related: { href: string; label: string }
}

const categoryGuides: Record<string, CategoryGuide> = {
  serum: {
    catalogTerms: ['face serum', 'facial serum', 'glow serum', 'vitamin c serum', 'niacinamide serum', 'hyaluronic acid serum'],
    heading: 'ফেস সিরামের দাম',
    title: 'ফেস সিরামের দাম বাংলাদেশে | Halalzi',
    description: 'বাংলাদেশে ফেস সিরামের দাম, প্যাক সাইজ ও স্টক দেখুন। ভিটামিন C, নিয়াসিনামাইড ও হায়ালুরোনিক অ্যাসিড সিরাম ব্র্যান্ড অনুযায়ী তুলনা করুন।',
    guideHeading: 'সিরামের দাম ও প্যাক সাইজ কীভাবে তুলনা করবেন',
    points: [
      { title: 'একই সাইজের দাম মিলিয়ে নিন', text: '১৫, ৩০ ও ৫০ মি.লি. প্যাকের দাম সরাসরি তুলনা করলে ভুল হতে পারে। একই সাইজের দাম দেখুন, অথবা প্যাকের দামকে মি.লি. দিয়ে ভাগ করে তুলনা করুন।' },
      { title: 'উপাদানের নাম ও ঘনত্ব দেখুন', text: 'ভিটামিন C, নিয়াসিনামাইড বা হায়ালুরোনিক অ্যাসিড খুঁজলে প্যাকের নাম ও উপাদান তালিকা মিলিয়ে নিন। ঘনত্ব লেবেলে লেখা থাকলে সেটিও তুলনা করুন।' },
      { title: 'ফেস সিরামের ভ্যারিয়েন্ট যাচাই করুন', text: 'পণ্যের পেজে সাইজ, উপাদান ও ছবি দেখুন। একই ব্র্যান্ডে কাছাকাছি নামে একাধিক সিরাম থাকতে পারে।' },
    ],
    related: { href: '/category/moisturizer', label: 'ময়েশ্চারাইজার দেখুন' },
  },
  sunscreen: {
    catalogTerms: ['sunscreen', 'sun screen', 'sunblock', 'sun block'],
    heading: 'সানস্ক্রিন',
    title: 'সানস্ক্রিনের দাম ও কেনার গাইড | Halalzi',
    description: 'সানস্ক্রিনের SPF, ফরম্যাট ও প্যাক সাইজ তুলনা করুন। জেল, ক্রিম, লোশন ও স্টিক সানস্ক্রিনের দাম ও স্টক দেখুন Halalzi-তে।',
    guideHeading: 'সানস্ক্রিন বেছে নেওয়ার আগে যা দেখবেন',
    points: [
      { title: 'SPF ও ব্রড স্পেকট্রাম', text: 'লেবেলে SPF ৩০ বা তার বেশি এবং broad spectrum লেখা আছে কি না দেখুন। Broad spectrum মানে UVA ও UVB দুই ধরনের রশ্মির বিরুদ্ধে সুরক্ষা।' },
      { title: 'জেল, ক্রিম, লোশন বা স্টিক', text: 'হালকা ফরম্যাট চাইলে জেল, ঘন টেক্সচার পছন্দ হলে ক্রিম, আর শরীরে সহজে ছড়াতে লোশন তুলনা করুন। স্টিক দিয়ে ছোট জায়গায় লাগানো সুবিধাজনক।' },
      { title: 'পানি ও ঘামের জন্য লেবেল দেখুন', text: 'সাঁতার বা ঘামের জন্য water resistant লেখা প্যাক দেখুন। কতক্ষণ পর আবার লাগাবেন, সেই নির্দেশনা প্যাকেটে মিলিয়ে নিন।' },
    ],
    source: 'https://www.aad.org/public/everyday-care/sun-protection/shade-clothing-sunscreen/how-to-select-sunscreen',
    related: { href: '/category/moisturizer', label: 'ময়েশ্চারাইজার দেখুন' },
  },
  moisturizer: {
    catalogTerms: ['moisturizer', 'moisturiser', 'moisturizing cream', 'moisturising cream', 'moisturizing lotion', 'moisturising lotion', 'body lotion'],
    heading: 'ময়েশ্চারাইজার',
    title: 'ময়েশ্চারাইজারের দাম ও কেনার গাইড | Halalzi',
    description: 'মুখ ও শরীরের ময়েশ্চারাইজার বেছে নিন। জেল, লোশন ও ক্রিমের ফরম্যাট, প্যাক সাইজ, দাম ও স্টক তুলনা করুন Halalzi-তে।',
    guideHeading: 'ময়েশ্চারাইজার বেছে নেওয়ার আগে যা দেখবেন',
    points: [
      { title: 'জেল, লোশন ও ক্রিমের পার্থক্য', text: 'জেল সাধারণত হালকা। লোশন সহজে ছড়ায়, আর ক্রিম লোশনের চেয়ে ঘন। শুষ্ক ত্বকের জন্য ক্রিমের মতো ঘন ফরম্যাট বিবেচনা করুন।' },
      { title: 'মুখের প্যাক ও বডি লোশন', text: 'মুখে নাকি শরীরে ব্যবহার করবেন, তা পণ্যের লেবেলে মিলিয়ে নিন। একই ব্র্যান্ডের ভ্যারিয়েন্ট ও প্যাক সাইজ আলাদা হতে পারে।' },
      { title: 'উপাদান ও সুগন্ধের লেবেল', text: 'উপাদানের তালিকায় সেরামাইড বা হায়ালুরোনিক অ্যাসিড আছে কি না দেখতে পারেন। সুগন্ধিতে অস্বস্তি হলে fragrance-free লেখা আছে কি না মিলিয়ে নিন।' },
    ],
    source: 'https://www.aad.org/public/everyday-care/skin-care-basics/dry/pick-moisturizer',
    related: { href: '/category/sunscreen', label: 'সানস্ক্রিন দেখুন' },
  },
}

export function getSkinCareCategoryGuide(slug: string): CategoryGuide | undefined {
  return Object.hasOwn(categoryGuides, slug) ? categoryGuides[slug] : undefined
}
