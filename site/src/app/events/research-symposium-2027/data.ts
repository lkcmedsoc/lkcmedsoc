import type { FlagshipMeta } from '@/lib/flagship';

export const base = '/events/research-symposium-2027';
export const event = {date:'24 March 2027', time:'4.30–8.30 PM', venue:'LKCMedicine Level 4 Auditorium, Novena Campus', deadline:'14 February 2027, 23:59 SGT', abstractUrl:'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=SJPOFSq-K0aPwOF2WpsgSiYWwBevdCpEjFwACzoQrbFURUs5VUozT0tXR1RaSkhXNEZOM0RTTENYMS4u&embed=true', registrationUrl:'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=SJPOFSq-K0aPwOF2WpsgSiYWwBevdCpEjFwACzoQrbFUNzZOUjZMVlBNREVKR0ZYMkZSTktOOFE2Ny4u&embed=true', email:'sms-research@e.ntu.edu.sg'};
export const nav = [['','Overview'],['/programme','Programme & Speakers'],['/abstracts','Abstract Submission'],['/registration','Registration'],['/faq','FAQs & Contact']];
export const captions = ['Oral presentation discussion','Symposium group photograph','Poster discussion','Poster presentation session','Guest address','Keynote address','Academic presentation','Token of appreciation','Feedback session','Research publication talk'];

/** How the event is listed on /events (src/lib/flagship.ts). */
export const meta: FlagshipMeta = {
  slug: 'research-symposium-2027',
  series: 'research-symposium',
  title: 'Research Symposium 2027',
  start: '2027-03-24',
  dateText: '24 March 2027',
  venue: 'LKCMedicine Auditorium',
  blurb: 'Share your research, exchange ideas and learn together. Abstracts close 14 February.',
  image: '/events/research-symposium-2027/photo-1.webp',
  eventId: 'e60a479c-0bbc-4f08-8e50-04221d33d0bb',
};
