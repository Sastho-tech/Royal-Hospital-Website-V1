import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api.js';

export const HOSPITAL_MEDIA_OPTIONS = [
  { label: 'Managing Director Portrait', value: '/assets/aistudio/image_5d6823d5.png' },
  { label: 'Ultrasound Suite', value: '/assets/gallery/ultrasound-chamber.jpg' },
  { label: 'Pathology Laboratory', value: '/assets/gallery/pathology-lab.jpg' },
  { label: '24-Hour Pharmacy Counter', value: '/assets/gallery/pharmacy-counter.jpg' },
  { label: 'Emergency & Triage Unit', value: '/assets/gallery/emergency-triage.jpg' },
  { label: 'General Surgery Suite', value: '/assets/services/general-surgery.jpg' },
  { label: 'Dermatology Chamber', value: '/assets/services/dermatology.jpg' },
  { label: 'ENT Examination Room', value: '/assets/services/ent.jpg' },
  { label: 'Orthopaedics & Bone X-Ray Desk', value: '/assets/services/orthopaedics.jpg' },
  { label: 'Neuromedicine & MRI Chamber', value: '/assets/services/neuromedicine.jpg' },
  { label: 'Cardiology & 12-Lead ECG Room', value: '/assets/services/cardiology.jpg' },
  { label: 'Infertility Care Artwork', value: '/assets/services/infertility-care.svg' },
  { label: 'Outpatient Consultation (Hero)', value: '/assets/hero-photo.png' },
  { label: 'Antenatal Diagnostics Monitor', value: '/assets/diagnostics-photo.png' },
  { label: 'Bedside Nursing Care (Story)', value: '/assets/story-photo.png' },
  { label: 'Mother & Child Wellness', value: '/assets/journal-wellbeing.png' },
  { label: 'Healthy Lifestyle & Check-ups', value: '/assets/journal-healthy-life.png' },
  { label: 'Diabetes Nutrition & Care', value: '/assets/journal-diabetes.png' },
  { label: 'Taherpur Location Map', value: '/assets/taherpur-map.png' },
];

export const FALLBACK_SITE_CONTENT = {
  header: {
    utilityNotice: '24/7 Hospital, Emergency & Pharmacy · Taherpur, Bagmara',
    utilityNoticeBn: '২৪/৭ হাসপাতাল, জরুরি বিভাগ ও ফার্মেসি · তাহেরপুর, বাগমারা',
  },
  home: {
    hero: {
      eyebrow: 'Taherpur, Bagmara · Serving Families Since 2018',
      eyebrowBn: 'তাহেরপুর, বাগমারা · ২০১৮ সাল থেকে পরিবারের নির্ভরযোগ্য চিকিৎসাসেবা',
      title: 'Care that feels',
      titleBn: 'আপনার ঘরের কাছেই',
      titleAccent: 'close to home.',
      titleAccentBn: 'নির্ভরযোগ্য বিশেষজ্ঞ চিকিৎসা।',
      subtitle:
        'Visiting specialists, 4D ultrasound, modern pathology, and round-the-clock hospital care—built for families in Taherpur and Bagmara.',
      subtitleBn:
        'তাহেরপুর ও বাগমারার মানুষের জন্য বিশেষজ্ঞ চিকিৎসক, ৪ডি আল্ট্রাসাউন্ড, আধুনিক প্যাথলজি Laboratory এবং ২৪/৭ জরুরি বিভাগ ও ফার্মেসি সেবা।',
      image: '/assets/hero-photo.png',
      visualTitle: 'Every person. Every story.',
      visualTitleBn: 'প্রতিটি মানুষ। প্রতিটি যত্ন।',
      visualSubtitle: 'Royal Ultrasound & Hospital · Taherpur',
      visualSubtitleBn: 'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল · তাহেরপুর',
      metrics: [
        {
          value: '24/7',
          valueBn: '২৪/৭',
          label: 'Emergency & Pharmacy',
          labelBn: 'জরুরি বিভাগ ও ফার্মেসি',
        },
        {
          value: '12+',
          valueBn: '১২+',
          label: 'Specialist Consultants',
          labelBn: 'বিশেষজ্ঞ চিকিৎসক',
        },
        {
          value: '4D',
          valueBn: '৪ডি',
          label: 'Ultrasound & Diagnostics',
          labelBn: 'আল্ট্রাসাউন্ড ও রোগ নির্ণয় সেবা',
        },
      ],
    },
    specialtiesHeader: {
      eyebrow: 'Care for every chapter',
      eyebrowBn: 'আমাদের ডিপার্টমেন্টসমূহ',
      title: 'The right specialist, closer to you.',
      titleBn: 'প্রয়োজনীয় সব ডিপার্টমেন্ট ও বিশেষজ্ঞ চিকিৎসক এক জায়গায়।',
      description: 'Explore ten specialist departments coordinated under one roof.',
      descriptionBn:
        'মেডিসিন, গাইনি, শিশু, সার্জারি ও ENT সহ ১০টিরও বেশি ডিপার্টমেন্টে নিয়মিত বহির্বিভাগ (OPD) চেম্বার ও পরামর্শ।',
    },
    diagnosticsBand: {
      eyebrow: 'Diagnostic precision',
      eyebrowBn: 'রোগ নির্ণয় সেবা',
      title: 'Modern imaging & lab testing under one roof.',
      titleBn: 'নির্ভুল পরীক্ষা ও দ্রুত রিপোর্ট — আধুনিক রোগ নির্ণয় সেবা।',
      description:
        'Clear answers help your doctor decide faster. Our diagnostic unit pairs modern 4D ultrasound and digital radiography with dependable in-house pathology.',
      descriptionBn:
        '৪ডি কালার আল্ট্রাসাউন্ড, ডিজিটাল X-Ray, ECG এবং আধুনিক প্যাথলজি Laboratory পরীক্ষার মাধ্যমে দ্রুত ও নির্ভরযোগ্য রিপোর্ট পাচ্ছেন তাহেরপুরেই।',
      image: '/assets/diagnostics-photo.png',
      cards: [
        {
          title: '4D Color Ultrasound',
          titleBn: '৪ডি কালার আল্ট্রাসাউন্ড',
          detail: 'High-resolution obstetric, abdominal, and Doppler imaging.',
          detailBn: 'প্রেগন্যান্সি, অ্যাবডোমেন এবং কালার ডপলার আল্ট্রাসাউন্ড ও নির্ভুল রিপোর্ট।',
        },
        {
          title: 'Digital & Dental X-Ray',
          titleBn: 'ডিজিটাল ও ডেন্টাল X-Ray',
          detail: 'Low-dose rapid radiographic imaging with clear reporting.',
          detailBn: 'কম রেডিয়েশনে দ্রুত ডিজিটাল X-Ray এবং স্পষ্ট রিপোর্ট।',
        },
        {
          title: 'ECG & Cardiac Screening',
          titleBn: 'ECG ও হৃদরোগ পরীক্ষা',
          detail: 'Immediate heart rhythm evaluation for preventive & urgent care.',
          detailBn: 'নিয়মিত স্বাস্থ্য পরীক্ষা ও জরুরি প্রয়োজনে তাৎক্ষণিক ECG সেবা।',
        },
        {
          title: 'Automated Pathology Lab',
          titleBn: 'আধুনিক প্যাথলজি Laboratory',
          detail: 'Reliable blood, hormone, diabetes, and biochemistry testing.',
          detailBn: 'রক্তের CBC, ডায়াবেটিস, হরমোন ও বায়োকেমিস্ট্রি পরীক্ষার নির্ভরযোগ্য Laboratory।',
        },
      ],
    },
    doctorsHeader: {
      eyebrow: 'Medical Specialists',
      eyebrowBn: 'বিশেষজ্ঞ চিকিৎসক',
      title: 'Trusted doctors behind your care.',
      titleBn: 'আমাদের অভিজ্ঞ ডাক্তার ও চেম্বারের সময়',
    },
    visitSteps: {
      eyebrow: 'A simpler way to begin',
      eyebrowBn: 'সহজ চিকিৎসাসেবা প্রক্রিয়া',
      title: 'You don’t have to figure it out alone.',
      titleBn: 'অ্যাপয়েন্টমেন্ট থেকে রিপোর্ট — সহজ ৩টি ধাপে সেবা নিন।',
      cards: [
        {
          stepLabel: '01. Find your care',
          stepLabelBn: 'ধাপ ০১',
          title: 'Start with what you need',
          titleBn: 'সঠিক ডাক্তার ও ডিপার্টমেন্ট বেছে নিন',
          description:
            'Browse our visiting specialists or departments. Unsure where to begin? Our desk is a phone call away.',
          descriptionBn:
            'আমাদের ডিপার্টমেন্টসমূহ থেকে আপনার প্রয়োজন অনুযায়ী বিশেষজ্ঞ চিকিৎসক এবং চেম্বারের সময় দেখুন।',
        },
        {
          stepLabel: '02. Request a visit',
          stepLabelBn: 'ধাপ ০২',
          title: 'Share your preference',
          titleBn: 'সহজেই অ্যাপয়েন্টমেন্ট নিন',
          description:
            'Pick your preferred doctor, date, and part of day online in under a minute.',
          descriptionBn:
            'পছন্দের তারিখ ও সময় দিয়ে অনলাইনে বা ফোনে অ্যাপয়েন্টমেন্ট নিন। আমাদের ডেস্ক থেকে দ্রুত কনফার্ম করা হবে।',
        },
        {
          stepLabel: '03. We confirm',
          stepLabelBn: 'ধাপ ০৩',
          title: 'Plan your visit together',
          titleBn: 'পরামর্শ, পরীক্ষা ও রিপোর্ট এক ছাদের নিচে',
          description:
            'Our coordination team calls to confirm your doctor’s exact chamber time before you travel.',
          descriptionBn:
            'বহির্বিভাগ (OPD) চেম্বার, রোগ নির্ণয় সেবা, Laboratory ও ২৪/৭ ফার্মেসি — সবকিছু একই সাথে।',
        },
      ],
    },
    storyBand: {
      eyebrow: 'Rooted in Bagmara',
      eyebrowBn: 'আমাদের পথচলা',
      title: 'A local beginning. A lasting commitment.',
      titleBn: 'তাহেরপুর ও বাগমারার মানুষের আস্থার হাসপাতাল।',
      description:
        'Founded in Taherpur in 2018, Royal Ultrasound & Hospital brings dependable specialist consultations, modern diagnostics, and calm family-focused hospital care right to our community.',
      descriptionBn:
        '২০১৮ সাল থেকে আমাদের লক্ষ্য ছিল একটাই — ভালো ডাক্তার, নির্ভরযোগ্য রোগ নির্ণয় সেবা এবং জরুরি চিকিৎসাসেবার জন্য যেন কোনো পরিবারকে দূরের শহরে ছুটতে না হয়।',
      image: '/assets/story-photo.png',
    },
    urgentBanner: {
      badge: '24/7',
      badgeBn: '২৪/৭',
      title: 'Here when care can’t wait.',
      titleBn: '২৪/৭ জরুরি চিকিৎসাসেবা ও ফার্মেসি',
      description:
        'Hospital admission, emergency desk, and in-house pharmacy are open around the clock. For urgent symptoms, visit immediately.',
      descriptionBn:
        'দিনরাত যেকোনো সময় জরুরি বিভাগ, প্রাথমিক চিকিৎসা, অক্সিজেন সাপোর্ট এবং ফার্মেসি সেবা খোলা রয়েছে।',
      phone: '+880 1780-800071',
    },
    journalHeader: {
      eyebrow: 'Blog & News',
      eyebrowBn: 'ব্লগ ও সংবাদ',
      title: 'Small steps for a healthier everyday.',
      titleBn: 'স্বাস্থ্য পরামর্শ ও হাসপাতালের সাম্প্রতিক খবর',
    },
    locationBand: {
      eyebrow: 'OUR LOCATION',
      eyebrowBn: 'আমাদের অবস্থান',
      hospitalName: 'Royal Ultrasound & Hospital',
      hospitalNameBn: 'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল',
      title: 'Find us in Taherpur.',
      titleBn: 'তাহেরপুরে আমাদের অবস্থান।',
      description:
        'South of Khandakar Mosque, beside the nursery, Taherpur Municipality, Bagmara, Rajshahi, Bangladesh.',
      descriptionBn:
        'খন্দকার মসজিদের দক্ষিণে, নার্সারির পাশে, তাহেরপুর পৌরসভা, বাগমারা, রাজশাহী, বাংলাদেশ।',
      hoursStatus: 'Open 24 Hours',
      hoursStatusBn: '২৪ ঘণ্টা খোলা',
      hoursLine: 'Open 24 Hours · Appointments +880 1780-800071',
      image: '/assets/taherpur-map.png',
      mapCardLabel: 'Hospital address',
      mapCardAddress:
        'Royal Ultrasound & Hospital, south of Khandakar Mosque, Taherpur Municipality, Bagmara, Rajshahi.',
      mapCardAddressBn:
        'খন্দকার মসজিদের দক্ষিণে, নার্সারির পাশে, তাহেরপুর পৌরসভা, বাগমারা, রাজশাহী, বাংলাদেশ।',
      googleMapsUrl:
        'https://www.google.com/maps/search/?api=1&query=Royal+Ultrasound+%26+Hospital+Taherpur+Bagmara+Rajshahi+Bangladesh',
      latitude: 24.5156353,
      longitude: 88.8475639,
    },
  },
  servicesPage: {
    heroEyebrow: 'Care & Services',
    heroEyebrowBn: 'আমাদের সেবাসমূহ',
    heroTitle: 'Comprehensive care for every stage of life.',
    heroTitleBn: 'আধুনিক রোগ নির্ণয় সেবা ও বিশেষজ্ঞ চিকিৎসা',
    heroDescription:
      'Specialist consultations, maternity care, 4D ultrasonography, clinical pathology, 24-hour pharmacy, and round-the-clock emergency support in Taherpur.',
    heroDescriptionBn:
      '৪ডি আল্ট্রাসাউন্ড, নির্ভরযোগ্য Laboratory, ২৪/৭ জরুরি বিভাগ, বহির্বিভাগ (OPD), ফার্মেসি ও বিশেষজ্ঞ ডিপার্টমেন্টসমূহ এক ছাদের নিচে।',
    diagnosticSectionEyebrow: 'Core Clinical Units',
    diagnosticSectionEyebrowBn: 'রোগ নির্ণয় সেবা ও হাসপাতাল সাপোর্ট',
    diagnosticSectionTitle: 'Hospital & Diagnostic Services',
    diagnosticSectionTitleBn: 'রোগ নির্ণয় সেবা, ফার্মেসি ও জরুরি চিকিৎসাসেবা',
    diagnosticSectionNote: 'Everyday diagnostics and hospital support under one roof',
    diagnosticSectionNoteBn:
      'নির্ভুল রিপোর্ট, মানসম্মত স্বাস্থ্য পরীক্ষা এবং ২৪ ঘণ্টা জরুরি ও ফার্মেসি সুবিধা।',
    specialtySectionEyebrow: 'Specialist Departments',
    specialtySectionEyebrowBn: 'আমাদের ডিপার্টমেন্টসমূহ',
    specialtySectionTitle: 'Medical Specialties',
    specialtySectionTitleBn: 'বিশেষজ্ঞ চিকিৎসকদের ডিপার্টমেন্টসমূহ',
  },
  doctorsPage: {
    heroEyebrow: 'Visiting Specialists · Taherpur',
    heroEyebrowBn: 'ডাক্তার খুঁজুন',
    heroTitle: 'The right doctor. A reassuring start.',
    heroTitleBn: 'অভিজ্ঞ বিশেষজ্ঞ চিকিৎসক ও চেম্বারের সময়সূচি',
    heroDescription:
      'Search visiting consultants by name, specialty, or chamber day and request a visit online.',
    heroDescriptionBn:
      'ডিপার্টমেন্ট বা চেম্বারের দিন অনুযায়ী আমাদের বিশেষজ্ঞ চিকিৎসক খুঁজুন এবং সরাসরি অ্যাপয়েন্টমেন্ট নিন।',
    travelNoticeTitle: 'Plan before you travel',
    travelNoticeTitleBn: 'রওনা দেওয়ার আগে চেম্বারের সময় ও সিরিয়াল নিশ্চিত করুন',
    travelNoticeDescription:
      'Chamber days reflect regular weekly visits, and online requests are confirmed by phone. Our desk verifies exact serial time before your journey.',
    travelNoticeDescriptionBn:
      'ভিজিটিং বিশেষজ্ঞ চিকিৎসকদের চেম্বারের সময় জরুরি অপারেশন বা ছুটির কারণে পরিবর্তিত হতে পারে। দূর থেকে আসার আগে অনুগ্রহ করে রিসেপশনে কল করে কনফার্ম করুন।',
    ctaTitle: 'Not sure which specialist to see?',
    ctaTitleBn: 'সহজেই বিশেষজ্ঞ চিকিৎসকের অ্যাপয়েন্টমেন্ট নিন',
    ctaDescription:
      'Share your symptoms with our coordination team and we’ll guide you to the right doctor.',
    ctaDescriptionBn:
      'অনলাইনে সিরিয়ালের অনুরোধ পাঠান অথবা সরাসরি আমাদের অ্যাপয়েন্টমেন্ট ডেস্কে কল করুন।',
  },
  galleryPage: {
    heroEyebrow: 'Hospital Gallery',
    heroEyebrowBn: 'ফটো গ্যালারি',
    heroTitle: 'Inside Royal Ultrasound & Hospital.',
    heroTitleBn: 'হাসপাতালের পরিবেশ, রোগ নির্ণয় সেবা ও নতুন ডাক্তার পরিচিতি',
    heroDescription:
      'A closer look at our clinical pathology lab, ultrasonography suite, 24-hour pharmacy, patient care spaces, and announcements welcoming new visiting specialists.',
    heroDescriptionBn:
      'আমাদের আধুনিক Laboratory, ৪ডি আল্ট্রাসাউন্ড, রোগী সেবা এবং নতুন যোগদানকারী বিশেষজ্ঞ চিকিৎসকদের পোস্টার এক নজরে দেখুন।',
  },
  blogPage: {
    heroEyebrow: 'Blog & News',
    heroEyebrowBn: 'ব্লগ ও সংবাদ',
    heroTitle: 'Hospital news, new specialists & health guides.',
    heroTitleBn: 'হাসপাতালের খবর, নতুন ডাক্তার আপডেট ও স্বাস্থ্য পরামর্শ',
    heroDescription:
      'Stay informed about newly joining visiting consultants, diagnostic updates, seasonal chamber notices, and practical everyday health advice for families in Bagmara.',
    heroDescriptionBn:
      'নতুন বিশেষজ্ঞ চিকিৎসক যোগদান, হেলথ ক্যাম্প বিজ্ঞপ্তি, রোগ নির্ণয় সেবা আপডেট এবং দৈনন্দিন স্বাস্থ্য পরামর্শ পড়ুন।',
  },
  aboutPage: {
    heroEyebrow: 'Rooted in Bagmara · Since 2018',
    heroEyebrowBn: 'আমাদের সম্পর্কে',
    heroTitle: 'A local beginning. A lasting commitment.',
    heroTitleBn: 'তাহেরপুর ও বাগমারায় আধুনিক ও মানবিক চিকিৎসাসেবার নির্ভরযোগ্য ঠিকানা।',
    heroDescription:
      'Royal Ultrasound & Hospital was founded in Taherpur in 2018 to bring specialist consultations, modern diagnostics, and 24/7 hospital care closer to families across Bagmara and Rajshahi.',
    heroDescriptionBn:
      '২০১৮ সালে প্রতিষ্ঠিত রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল বিশেষজ্ঞ চিকিৎসক, ৪ডি আল্ট্রাসাউন্ড, আধুনিক প্যাথলজি Laboratory এবং ২৪/৭ জরুরি বিভাগ ও ফার্মেসি সেবা নিয়ে মানুষের পাশে রয়েছে।',
    missionEyebrow: 'Our mission',
    missionEyebrowBn: 'আমাদের লক্ষ্য ও সেবা',
    missionTitle: 'Every person. Every story.',
    missionTitleBn: 'আধুনিক রোগ নির্ণয় সেবা ও আন্তরিক চিকিৎসাসেবা প্রতিটি রোগীর জন্য।',
    missionDescription:
      'We believe quality healthcare should feel calm, clear, and respectful—whether you are visiting for a routine ultrasound, a specialist consultation, or urgent round-the-clock care.',
    missionDescriptionBn:
      'নিয়মিত বহির্বিভাগ (OPD) চেম্বার, অভিজ্ঞ বিশেষজ্ঞ চিকিৎসক, নির্ভুল Laboratory রিপোর্ট এবং সার্বক্ষণিক জরুরি চিকিৎসাসেবা নিশ্চিত করে আমরা রোগী ও পরিবারের আস্থা অর্জন করেছি।',
    missionImage: '/assets/story-photo.png',
    managingDirector: {
      portraitImage: '/assets/aistudio/image_5d6823d5.png',
      eyebrow: 'MESSAGE FROM MANAGING DIRECTOR',
      eyebrowBn: 'ব্যবস্থাপনা পরিচালকের বাণী',
      headline: 'Our Commitment to Modern & Compassionate Healthcare',
      headlineBn: 'আধুনিক ও মানবিক স্বাস্থ্যসেবায় আমাদের অঙ্গীকার',
      name: 'Md. Abdul Malek Sarker',
      nameBn: 'মোঃ আব্দুল মালেক সরকার',
      role: 'Managing Director',
      roleBn: 'ব্যবস্থাপনা পরিচালক',
      organization: 'Royal Ultrasound & Hospital',
      organizationBn: 'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল',
      locationLine: 'Royal Ultrasound & Hospital, Taherpur, Bagmara, Rajshahi',
      locationLineBn: 'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল, তাহেরপুর, বাগমারা, রাজশাহী',
      paragraph1:
        'Royal Ultrasound & Hospital began its journey in 2018 with a dedicated vision to bring modern, reliable, and quality healthcare to families across Bagmara Upazila.',
      paragraph1Bn:
        'বাগমারা উপজেলা পর্যায়ে আধুনিক এবং মানসম্মত স্বাস্থ্য সেবা দেয়ার প্রত্যয়ে রয়্যাল আল্ট্রাসাউন্ড এবং হাসপাতালের যাত্রা শুরু হয় ২০১৮ সালে।',
      paragraph2:
        'Working every day as a trusted private hospital in Taherpur Municipality, Bagmara, Rajshahi, we strive to set a dependable standard in private healthcare and expand accessible medical care for our community.',
      paragraph2Bn:
        'বেসরকারি খাতে দৃষ্টান্ত স্থাপন এবং স্বাস্থ্যসেবা সুবিধা দিতে রাজশাহী জেলার বাগমারা উপজেলার তাহেরপুর পৌরসভায় বেসরকারি হাসপাতাল হিসাবে প্রতিনিয়ত কাজ করে যাচ্ছে রয়্যাল আল্ট্রাসাউন্ড এবং হাসপাতাল।',
      paragraph3:
        'Through experienced doctors, modern diagnostic technology, and round-the-clock compassionate care, our core promise is to ensure accurate diagnosis and trustworthy treatment for the people of Taherpur and Bagmara.',
      paragraph3Bn:
        'দক্ষ চিকিৎসক, আধুনিক ডায়াগনস্টিক প্রযুক্তি এবং ২৪ ঘণ্টা মানবিক সেবার মাধ্যমে তাহেরপুর ও বাগমারাবাসীর নির্ভুল রোগ নির্ণয় এবং নির্ভরযোগ্য চিকিৎসা নিশ্চিত করাই আমাদের মূল অঙ্গীকার।',
      licensesHeading: 'OFFICIAL REGULATORY LICENSES & ACCREDITATIONS',
      licensesHeadingBn: 'সরকারি নিবন্ধন ও অনুমোদনসমূহ',
      licenses: [
        {
          id: 'hospital',
          variant: 'cerulean',
          label: 'Hospital License Number',
          labelBn: 'হাসপাতাল লাইসেন্স নম্বর',
          number: 'HSM4322553',
          badge: 'DGHS Registered',
          badgeBn: 'স্বাস্থ্য অধিদপ্তর (DGHS) নিবন্ধিত',
        },
        {
          id: 'diagnostic',
          variant: 'cerulean',
          label: 'Diagnostic License Number',
          labelBn: 'ডায়াগনস্টিক লাইসেন্স নম্বর',
          number: 'HSM4513422',
          badge: 'DGHS Registered',
          badgeBn: 'স্বাস্থ্য অধিদপ্তর (DGHS) নিবন্ধিত',
        },
        {
          id: 'baera',
          variant: 'berry',
          label: 'BAERA License Number',
          labelBn: 'BAERA লাইসেন্স নম্বর',
          number: '7931',
          badge: 'BAERA Approved',
          badgeBn: 'BAERA অনুমোদিত',
        },
      ],
    },
  },
  patientGuidePage: {
    heroEyebrow: 'Patient Guide',
    heroEyebrowBn: 'রোগী গাইড',
    heroTitle: 'Preparing for your visit.',
    heroTitleBn: 'হাসপাতালে আসার আগে প্রয়োজনীয় তথ্য',
    heroDescription:
      'Everything you need to know before visiting Royal Ultrasound & Hospital in Taherpur.',
    heroDescriptionBn:
      'অ্যাপয়েন্টমেন্ট, ডাক্তারের চেম্বারের সময়, রোগ নির্ণয় সেবা, রিপোর্ট সংগ্রহ এবং রোগীর গোপনীয়তা সম্পর্কে সহজ নির্দেশনা।',
    cards: [
      {
        stepLabel: '01. Before you arrive',
        stepLabelBn: 'ধাপ ০১',
        title: 'What to bring',
        titleBn: 'আসার আগে করণীয়',
        description:
          'Bring previous prescriptions, recent diagnostic reports, and your current list of medicines so your doctor has the complete picture.',
        descriptionBn:
          'আগের প্রেসক্রিপশন, পুরোনো রিপোর্ট এবং বর্তমানে যে ওষুধগুলো খাচ্ছেন তার তালিকা সাথে আনুন। দূর থেকে আসার আগে রিসেপশনে কল করে ডাক্তারের চেম্বারের সময় নিশ্চিত করুন।',
      },
      {
        stepLabel: '02. Confirmation',
        stepLabelBn: 'ধাপ ০২',
        title: 'How bookings work',
        titleBn: 'রোগ নির্ণয় সেবা ও রিপোর্ট সংগ্রহ',
        description:
          'Online requests are confirmed by phone. Our team will call the number you provide to finalize your doctor’s chamber slot.',
        descriptionBn:
          'রক্তের খালি পেটের পরীক্ষা (যেমন: ফাস্টিং সুগার বা লিপিড প্রোফাইল) থাকলে ৮–১০ ঘণ্টা না খেয়ে আসুন। আল্ট্রাসাউন্ড ও Laboratory রিপোর্ট নির্ধারিত সময়ে রিসেপশন থেকে সংগ্রহ করুন।',
      },
      {
        stepLabel: '03. Urgent symptoms',
        stepLabelBn: 'ধাপ ০৩',
        title: '24/7 Emergency',
        titleBn: 'জরুরি বিভাগ ও ফার্মেসি সহায়তা',
        description:
          'For urgent symptoms, please come directly to our 24/7 emergency desk—do not wait for an online appointment callback.',
        descriptionBn:
          'জরুরি বিভাগ এবং ফার্মেসি দিনরাত ২৪ ঘণ্টা খোলা থাকে। যেকোনো জরুরি প্রয়োজনে সরাসরি জরুরি বিভাগে যোগাযোগ করুন বা আমাদের হটলাইনে কল করুন।',
      },
    ],
    privacyEyebrow: 'Privacy & booking consent',
    privacyEyebrowBn: 'রোগীর গোপনীয়তা ও নিরাপত্তা',
    privacyTitle: 'How we use your contact details',
    privacyTitleBn: 'আপনার রিপোর্ট ও ব্যক্তিগত তথ্য সম্পূর্ণ সুরক্ষিত',
    privacyDescription:
      'Details shared through our appointment or inquiry forms are used solely by Royal Ultrasound & Hospital’s care coordination team to schedule and confirm your visit.',
    privacyDescriptionBn:
      'রয়েল আল্ট্রাসাউন্ড এন্ড হাসপাতালে প্রতিটি রোগীর ব্যক্তিগত তথ্য, অ্যাপয়েন্টমেন্টের হিস্টোরি এবং মেডিকেল রিপোর্ট সর্বোচ্চ গোপনীয়তার সাথে সংরক্ষণ করা হয়।',
  },
  contactPage: {
    heroEyebrow: 'Contact & Visit',
    heroEyebrowBn: 'যোগাযোগ ও অবস্থান',
    heroTitle: 'Find us in Taherpur.',
    heroTitleBn: 'অ্যাপয়েন্টমেন্ট, জরুরি বিভাগ বা যেকোনো তথ্যের জন্য যোগাযোগ করুন।',
    heroDescription:
      'South of Khandakar Mosque, beside the nursery, Taherpur Municipality, Bagmara, Rajshahi, Bangladesh.',
    heroDescriptionBn:
      'ডাক্তারের চেম্বারের সময়, রোগ নির্ণয় সেবা, রিপোর্ট বা জরুরি চিকিৎসাসেবা জানতে সরাসরি ফোন করুন অথবা বার্তা পাঠান।',
    phoneCardTitle: 'Direct phone & hours',
    phoneCardTitleBn: 'সরাসরি যোগাযোগ ও হটলাইন',
    phoneAppointments: '+880 1780-800071',
    phoneInfo: '+880 1314-200607',
    email: 'admin@royalcarebd.com',
    hoursText: 'Open 24 hours (Hospital, Emergency & Pharmacy)',
    hoursTextBn: '২৪ ঘণ্টা খোলা · সপ্তাহে ৭ দিন (জরুরি বিভাগ ও ফার্মেসি)',
    mapImage: '/assets/taherpur-map.png',
    formCardTitle: 'Send an inquiry',
    formCardTitleBn: 'আমাদের বার্তা পাঠান',
  },
  footer: {
    description:
      'Serving Taherpur, Bagmara & Rajshahi with specialist care, 4D diagnostics, and 24/7 emergency support since 2018.',
    descriptionBn:
      'তাহেরপুর ও বাগমারার মানুষের জন্য বিশেষজ্ঞ চিকিৎসক, আধুনিক রোগ নির্ণয় সেবা, ৪ডি আল্ট্রাসাউন্ড, Laboratory এবং ২৪/৭ জরুরি বিভাগ ও ফার্মেসি সেবা।',
    address:
      'South of Khandakar Mosque, beside the nursery, Taherpur Municipality, Bagmara, Rajshahi.',
    addressBn: 'খন্দকার মসজিদের দক্ষিণে, নার্সারির পাশে, তাহেরপুর পৌরসভা, বাগমারা, রাজশাহী।',
    taglineBn: 'আপনার সুস্থতায়, আপনার পাশে।',
    copyright: '© 2026 Royal Ultrasound & Hospital',
    copyrightBn: '© ২০২৬ রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল। সর্বস্বত্ব সংরক্ষিত।',
    locationTag: 'Taherpur · Bagmara · Rajshahi · Bangladesh',
    locationTagBn: 'তাহেরপুর · বাগমারা · রাজশাহী · বাংলাদেশ',
    facebookUrl: 'https://facebook.com',
  },
};

export function pickSiteText(lang, enVal, bnVal, fallback = '') {
  if (lang === 'bn') {
    return (typeof bnVal === 'string' && bnVal.trim()) || (typeof enVal === 'string' && enVal.trim()) || fallback;
  }
  return (typeof enVal === 'string' && enVal.trim()) || (typeof bnVal === 'string' && bnVal.trim()) || fallback;
}

const SiteContentContext = createContext({
  content: FALLBACK_SITE_CONTENT,
  refreshSiteContent: async () => {},
});

export function SiteContentProvider({ children }) {
  const [content, setContent] = useState(FALLBACK_SITE_CONTENT);

  const refreshSiteContent = useCallback(async () => {
    try {
      const data = await api.getSiteContent();
      if (data && data.content) {
        setContent(data.content);
      }
    } catch {
      // Keep fallback content cleanly if API is temporarily unavailable
    }
  }, []);

  useEffect(() => {
    refreshSiteContent();
  }, [refreshSiteContent]);

  return (
    <SiteContentContext.Provider value={{ content, refreshSiteContent }}>
      {children}
    </SiteContentContext.Provider>
  );
}

export function useSiteContent() {
  return useContext(SiteContentContext);
}
