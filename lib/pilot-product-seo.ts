import { catalogBatchSeo } from './product-seo-catalog-batches'

type PilotProduct = {
  size?: string
  searchTitle?: string
  searchDescription?: string
  description: string
  verifiedDetails?: string
  source?: string
  gtin13?: string
}

// Match the exact catalog SKU. Descriptions below use only the verified
// product identity and pack size unless a manufacturer source is provided.
const pilotProducts: Record<string, PilotProduct> = {
  '8901030913013': { size: '725 ml', description: 'ভ্যাসলিন হেলদি ব্রাইট ডেইলি ব্রাইটেনিং ইভেন টোন বডি লোশন। এটি ৭২৫ মি.লি. সেরাম-ইন-লোশন প্যাক।' },
  '8901030912955': { size: '725 ml', description: 'ভ্যাসলিন ইনটেনসিভ কেয়ার এসেনশিয়াল হিলিং সেরাম-ইন-লোশন। শরীরের যত্নের জন্য এই প্যাকের পরিমাণ ৭২৫ মি.লি.।' },
  '6281006593534': { size: '725 ml', description: 'ভ্যাসলিন ইনটেনসিভ কেয়ার অ্যালো সুথ বডি লোশন। এটি অ্যালো সুথ ভ্যারিয়েন্টের ৭২৫ মি.লি. প্যাক।' },
  '8901030912993': { size: '725 ml', description: 'ভ্যাসলিন ইনটেনসিভ কেয়ার সুথিং হাইড্রেশন বডি লোশন। এই ভ্যারিয়েন্টের প্যাক সাইজ ৭২৫ মি.লি.।' },
  '8809634610034': {
    size: '50 ml',
    description: 'AXIS-Y Dark Spot Correcting Glow Serum-এর ৫০ মি.লি. প্যাক। এতে ৫% নিয়াসিনামাইড ও স্কোয়ালেন রয়েছে।',
    verifiedDetails: 'ব্র্যান্ডের তথ্য অনুযায়ী এই ফেস সিরামের প্রধান উপাদানের মধ্যে ৫% নিয়াসিনামাইড, স্কোয়ালেন ও রাইস ব্র্যান এক্সট্র্যাক্ট রয়েছে। আপনার হাতে থাকা প্যাকের উপাদান তালিকা মিলিয়ে নিন।',
    source: 'https://www.axis-y.com/collections/allproducts/products/dark-spot-correcting-glow-serum',
    gtin13: '8809634610034',
  },
  '3337875597371': { size: '50 ml', description: 'CeraVe Moisturising Cream-এর ৫০ মি.লি. প্যাক। লেবেল অনুযায়ী এটি শুষ্ক থেকে খুব শুষ্ক ত্বকের জন্য।' },
  '8809747942121': { size: '50 ml', description: 'Missha All Around Safe Block Aqua Sun সানস্ক্রিন। প্যাকের পরিমাণ ৫০ মি.লি. এবং লেবেলে SPF50+ PA++++ উল্লেখ আছে।' },
  '8710447486337': { size: '50 ml', description: 'Simple Kind to Skin Vital Vitamin Day Cream-এর ৫০ মি.লি. প্যাক। এটি Simple-এর Vital Vitamin ডে ক্রিম ভ্যারিয়েন্ট।' },
  '3337875597197': {
    size: '236 ml',
    description: 'CeraVe Foaming Cleanser-এর ২৩৬ মি.লি. প্যাক। স্বাভাবিক থেকে তৈলাক্ত ত্বকের জন্য ফোমিং জেল ক্লেনজার।',
    verifiedDetails: 'প্রস্তুতকারকের তথ্য অনুযায়ী এই জেল ক্লেনজার মুখ ও শরীরের জন্য ব্যবহার করা যায়। এতে তিন ধরনের সেরামাইড, নিয়াসিনামাইড ও হায়ালুরোনিক অ্যাসিড রয়েছে।',
    source: 'https://uk.lorealdermatologicalbeautypartnershop.com/en/foaming-cleanser/GB3337875597197.html',
    gtin13: '3337875597197',
  },
  '3337875773430': { size: '236 ml', description: 'CeraVe Hydrating Foaming Oil Cleanser-এর ২৩৬ মি.লি. প্যাক। এটি Hydrating Foaming Oil ভ্যারিয়েন্ট।' },
  '3337875684118': { size: '236 ml', description: 'CeraVe SA Smoothing Cleanser-এর ২৩৬ মি.লি. প্যাক। লেবেলে শুষ্ক, রুক্ষ ও বাম্পি ত্বকের জন্য উল্লেখ করা আছে।' },
  '3337875597210': { size: '236 ml', description: 'CeraVe Moisturising Lotion-এর ২৩৬ মি.লি. প্যাক। এই তালিকাটি ব্র্যান্ডের ময়েশ্চারাইজিং লোশন ভ্যারিয়েন্টের জন্য।' },
  '8710908435812': { size: '125 ml', description: 'Simple Kind to Skin Protecting Light Moisturizer-এর ১২৫ মি.লি. প্যাক। এটি Protecting Light ভ্যারিয়েন্ট।' },
  '6928820043042': { size: '125 ml', description: 'Garnier Micellar Cleansing Water All-in-1 Pink-এর ১২৫ মি.লি. প্যাক। এটি গোলাপি প্যাকের ভ্যারিয়েন্ট।' },
  '8809576261127': { size: '125 ml', description: 'SKIN1004 Madagascar Centella Ampoule Foam-এর ১২৫ মি.লি. প্যাক। এটি Centella লাইনের ফোম ক্লেনজার।' },
  '8809634610959': { size: '125 ml', description: 'AXIS-Y Dark Spot Correcting Glow Toner-এর ১২৫ মি.লি. প্যাক। এটি Dark Spot Correcting লাইনের টোনার।' },
  '3606000514959': { size: '75 ml', description: 'CeraVe Hydrating Sunscreen Broad Spectrum SPF50-এর ৭৫ মি.লি. প্যাক।' },
  '8851932353885': { size: '300 ml', description: 'Sunsilk Smooth & Manageable শ্যাম্পুর ৩০০ মি.লি. প্যাক। এটি Smooth & Manageable ভ্যারিয়েন্ট।' },
  '8851932355162': { size: '300 ml', description: 'Sunsilk Hair Fall Solution শ্যাম্পুর ৩০০ মি.লি. প্যাক। এটি Hair Fall Solution নামে তালিকাভুক্ত ভ্যারিয়েন্ট।' },
  '8851932355131': { size: '300 ml', description: 'Sunsilk Black Shine শ্যাম্পুর ৩০০ মি.লি. প্যাক। এটি Sunsilk-এর Black Shine ভ্যারিয়েন্ট।' },
  '8909106093744': {
    size: '400 ml',
    description: 'Vaseline Cocoa Glow No-sticky Lotion-এর ৪০০ মি.লি. প্যাক। ভ্যাসলিনের বডি লোশনের মধ্যে কোকো গ্লো ভ্যারিয়েন্ট খুঁজলে এই প্যাকটি দেখুন।',
    searchTitle: 'Vaseline Cocoa Glow Body Lotion 400ml দাম | Halalzi',
    searchDescription: 'ভ্যাসলিন কোকো গ্লো নন-স্টিকি বডি লোশন ৪০০ মি.লি. (বারকোড 8909106093744)। Halalzi-তে বর্তমান দাম, প্যাকের ছবি ও স্টক দেখে অর্ডার করুন।',
  },
  '8901247579965': { size: '115 ml', description: 'Streax Shine With Walnut Oil Hair Serum-এর ১১৫ মি.লি. প্যাক। এটি ওয়ালনাট অয়েল হেয়ার সিরামের ভ্যারিয়েন্ট।' },
  '8906042180699': { size: '15 g', description: 'Ubik Lipzlite Lip Lightening Cream-এর ১৫ গ্রাম প্যাক। এটি ঠোঁটের জন্য তৈরি লিপ ক্রিম।' },
  '8909106093553': {
    size: '400 ml',
    description: 'Vaseline Deep Moisture Non-sticky Lotion-এর ৪০০ মি.লি. প্যাক। এই পণ্যটি ভ্যাসলিনের ডিপ ময়েশ্চার বডি লোশন ভ্যারিয়েন্ট।',
    searchTitle: 'Vaseline Deep Moisture Body Lotion 400ml দাম | Halalzi',
    searchDescription: 'ভ্যাসলিন ডিপ ময়েশ্চার নন-স্টিকি বডি লোশন ৪০০ মি.লি. (বারকোড 8909106093553)। Halalzi-তে বর্তমান দাম, প্যাকের ছবি ও স্টক দেখে অর্ডার করুন।',
  },
  '6903071025054': { size: '30 ml', description: 'BOB Flawless Smooth Illuminating Long Wear Moist Foundation-এর পরিমাণ ৩০ মি.লি.। অর্ডারের আগে প্যাকের ছবিতে ভ্যারিয়েন্টের নাম মিলিয়ে নিন।' },
  '4005808890590': { size: '100 ml', description: 'Nivea Refreshingly Soft Moisturizing Cream-এর ১০০ মি.লি. প্যাক। নিভিয়ার Soft ময়েশ্চারাইজিং ক্রিমের এই সাইজটি দেখে অর্ডার করুন।' },
  '8909106027893': { size: '100 ml', description: 'Pond’s Hydra Miracle with Cera Hyamino Light Moisturiser-এর ১০০ মি.লি. প্যাক। একই ময়েশ্চারাইজারের ছোট প্যাকও আছে, তাই অর্ডারের আগে সাইজ মিলিয়ে নিন।' },
  '8944000592511': { size: '200 ml', description: 'Lilac Daily Soft Moisturizing Body Lotion-এর ২০০ মি.লি. প্যাক। এটি লাইলাকের Daily Soft বডি লোশন।' },
  '8904506600028': { size: '118 ml', description: 'Cetaphil Gentle Skin Cleanser-এর ১১৮ মি.লি. প্যাক। Cetaphil-এর ক্লেনজারগুলোর মধ্যে এটি Gentle Skin Cleanser ভ্যারিয়েন্ট।' },
  '8909106027879': { size: '25 ml', description: 'Pond’s Hydra Miracle with Cera Hyamino Light Moisturiser-এর ২৫ মি.লি. প্যাক। এটি এই ভ্যারিয়েন্টের ছোট সাইজ।' },
  '8859362516603': { size: '85 g', description: 'YC Acne Whitening Lemon Extract Face Wash-এর ৮৫ গ্রাম প্যাক। এটি YC-এর Lemon Extract ফেসওয়াশ ভ্যারিয়েন্ট।' },
  '8994993014231': { size: '40 ml', description: 'Garnier Men Turbo Bright Spotless Serum-এর ৪০ মি.লি. প্যাক। এই পণ্যের লেবেলে SPF50+ উল্লেখ আছে।' },
  '8992304078873': { size: '410 ml', description: 'L’Oréal Paris Elseve Color Protect শ্যাম্পুর ৪১০ মি.লি. প্যাক। রং করা চুলের জন্য ব্র্যান্ডের Color Protect ভ্যারিয়েন্ট।' },
  '8943456789261': { size: '120 ml', description: 'Guerniss Raw Hair Serum-এর ১২০ মি.লি. প্যাক। এটি Guerniss-এর Raw হেয়ার সিরাম ভ্যারিয়েন্ট।' },
  '8904386106641': { description: 'MARS Creamy Matte Lipstick-এর ০৭ Majestic Mambo শেড। এই পেজের দাম, ছবি ও স্টক ওই নির্দিষ্ট শেডের জন্য।' },
  '4902430733830': { size: '50 g', description: 'Olay Luminous Light Perfecting Night Cream-এর ৫০ গ্রাম প্যাক। এটি Olay Luminous সিরিজের নাইট ক্রিম।' },
  '8901030989827': { size: '50 g', description: 'Pond’s Bright Beauty Anti-Dullness Face Wash-এর ৫০ গ্রাম প্যাক। এটি Bright Beauty লাইনের ফেসওয়াশ।' },
  '4902430412988': { size: '380 ml', description: 'Pantene Pro-Vitamin Hair Fall Shampoo-এর ৩৮০ মি.লি. প্যাক। এটি Pantene-এর Hair Fall শ্যাম্পু ভ্যারিয়েন্ট।' },
  '8909106027886': { size: '50 ml', description: 'Pond’s Hydra Miracle with Cera Hyamino Light Moisturiser-এর ৫০ মি.লি. প্যাক। একই ভ্যারিয়েন্টের ২৫ ও ১০০ মি.লি. সাইজের সঙ্গে মিলিয়ে নিন।' },
  '3499320017251': { size: '100 g', description: 'Cetaphil Baby Soothing Moisturising Cream-এর ১০০ গ্রাম প্যাক। এটি Cetaphil Baby লাইনের ময়েশ্চারাইজিং ক্রিম।' },
}

export function getPilotProductSeo(slug: string, supplierSku: string | null): PilotProduct | undefined {
  const sku = slug.match(/-([0-9]{8,14})$/)?.[1]
  if (!sku || (supplierSku?.trim() && supplierSku.trim() !== sku)) return undefined
  return pilotProducts[sku] ?? catalogBatchSeo[sku]
}
