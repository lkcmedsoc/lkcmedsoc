// Everything the Research Symposium 2027 pages say lives here, so dates, links and speakers change in one place.
// Files (photos, PDFs) are in public/symposium.

export const base = '/research/symposium-2027';

export const event = {
  edition: '2nd edition',
  date: '24 March 2027',
  time: '4.30–8.30 PM',
  venue: 'LKCMedicine Level 4 Auditorium, Novena Campus',
  deadline: '14 February 2027, 23:59 SGT',
  deadlineDay: '14 February 2027',
  decisionDay: '25 February 2027',
  abstractUrl: 'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=SJPOFSq-K0aPwOF2WpsgSiYWwBevdCpEjFwACzoQrbFURUs5VUozT0tXR1RaSkhXNEZOM0RTTENYMS4u&embed=true',
  registrationUrl: 'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=SJPOFSq-K0aPwOF2WpsgSiYWwBevdCpEjFwACzoQrbFUNzZOUjZMVlBNREVKR0ZYMkZSTktOOFE2Ny4u&embed=true',
  templateUrl: 'https://docs.google.com/document/d/1HYW7qcU2-QP5hcUmYXzCllS2YAN_pqo2atZ-f_eICIw/edit?usp=sharing',
  email: 'sms-research@e.ntu.edu.sg',
  // Once the symposium is an event on the Activities site, put its id here: Registration then sends people to its RSVP
  // (members and guests, QR check-in on the day) instead of the Microsoft Form above.
  activityId: '',
};

export const rsvpUrl = event.activityId ? `https://activities.lkcmedsoc.com/#/e/${event.activityId}` : '';

export const tabs: [string, string][] = [
  ['', 'Overview'],
  ['/programme', 'Programme & speakers'],
  ['/abstracts', 'Abstracts'],
  ['/registration', 'Registration'],
  ['/faq', 'FAQs & contact'],
];

export const categories = ['Clinical Practice', 'Population and Global Health', 'Medical Education', 'Data Science', 'Laboratory and Translational Science'];

export const speakers = [
  {
    role: 'Guest of honour',
    name: 'Prof Lim Tock Han',
    photo: '/symposium/lim-tock-han.jpg',
    title: 'Group Chairman Medical Board (Clinical), NHG Health',
    bio: [
      'Prof Lim Tock Han is a pioneering clinician-leader who has made significant contributions to medical education and clinical excellence in Singapore. As Group Chairman Medical Board (Clinical) at NHG Health, he provides expert guidance on clinical standards and governance.',
      'Previously, he served as Deputy Group CEO for Education and Research and was the founding Education Director at NHG, where he established the foundations for undergraduate and clinical training across the cluster. A senior ophthalmologist, Prof Lim played a key role in the development of the NHG Eye Institute at Tan Tock Seng Hospital. He continues to advise NHG’s education and research strategies, and chairs national bodies including the Clinical Optometry Practice Implementation Committee and the Optometry and Optician Board.',
      'Prof Lim’s academic background includes an MBBS, a Master of Medicine in Ophthalmology, and fellowships from the Royal College of Surgeons of Edinburgh and the Academy of Medicine, Singapore. A respected educator and clinician, he has helped shape the future of healthcare through his dedication to clinical excellence, professional standards, and medical education.',
    ],
  },
  {
    role: 'Keynote speaker',
    name: 'Prof Joseph J Y Sung',
    photo: '/symposium/joseph-sung.jpg',
    title: 'Distinguished University Professor · Senior Vice President (Health & Life Sciences) · Dean, Lee Kong Chian School of Medicine · Director, Centre of AI in Medicine · Nanyang Technological University, Singapore',
    bio: [
      'Professor Sung is currently a Distinguished University Professor, Senior Vice President (Health & Life Sciences), Dean of the Lee Kong Chian School of Medicine and Director of AI in Medicine at Nanyang Technological University, Singapore.',
      'He obtained his medical degree (MBBS) from The University of Hong Kong and was awarded a PhD in Biomedical Sciences by the University of Calgary and an MD by The Chinese University of Hong Kong. From 2010 to 2017, he served as the Vice-Chancellor and President of The Chinese University of Hong Kong.',
      'Professor Sung’s research interests include intestinal bleeding, Helicobacter pylori, peptic ulcers, hepatitis B, colorectal cancer, and other cancers of the digestive system. In recent years, his work has expanded to studies on the gut microbiome, digestive diseases, and the application of artificial intelligence in clinical medicine. He has authored over 1,000 scientific articles published in leading medical and scientific journals. His most recent book, “Artificial Intelligence in Medicine: From Ethical, Social, and Legal Perspectives”, was published in 2024.',
      'Professor Sung has been recognized as a “Highly Cited Researcher” by Clarivate Analytics for 8 consecutive years from 2018 to 2025.',
    ],
  },
];

export const schedule: [string, string][] = [
  ['4.30 – 5.00 pm', 'Registration'],
  ['5.00 – 5.15 pm', 'Welcome and Opening Address'],
  ['5.15 – 5.30 pm', 'Guest of Honour Address by Prof Lim Tock Han'],
  ['5.30 – 5.45 pm', 'Keynote Address by Prof Joseph Sung'],
  ['5.45 – 6.30 pm', 'Oral Presentations (Scholarly Project)'],
  ['6.30 – 7.15 pm', 'Oral Presentations (General)'],
  ['7.15 – 8.15 pm', 'Reception and Poster Session'],
  ['8.15 – 8.30 pm', 'Prize Presentation'],
];

export const faq: [string, string][] = [
  ['When is the symposium?', `${event.date} · ${event.time} (SGT).`],
  ['Where is the symposium?', event.venue],
  ['What submission tracks are available?', 'Scholarly Project and General.'],
  ['When is the abstract deadline?', event.deadline],
  ['How do I register?', 'Use the form on the Registration page.'],
];

export const gallery = [
  'Oral presentation discussion', 'Symposium group photograph', 'Poster discussion', 'Poster presentation session', 'Guest address',
  'Keynote address', 'Academic presentation', 'Token of appreciation', 'Feedback session', 'Research publication talk',
].map((caption, i) => ({ caption, src: `/symposium/photo-${i}.webp` }));
