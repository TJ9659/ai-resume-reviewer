export const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/;
export const PHONE = /\+?\(?\d[\d\s().-]{7,}\d/;
export const STREET_ADDRESS =
  /\b\d+[a-z]?,?\s+[\w\s.,'-]{0,40}\b(road|rd|street|st|avenue|ave|lane|drive|jalan|jln|lorong|taman)\b/i;

const YEAR_RANGE = /(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}/;
const MIN_PHONE_DIGITS = 9;

export const countDigits = (text: string) => text.replace(/\D/g, "").length;

export const isPhoneNumber = (text: string) =>
  countDigits(text) >= MIN_PHONE_DIGITS && !YEAR_RANGE.test(text);

export const LINK_URL =
  /linkedin\.com|github\.com|gitlab\.com|behance\.net|https?:\/\/|www\.|\b[\w-]+\.(com|dev|io|me|net|org|app|my)\b/i;
export const PERSONAL_DETAIL =
  /\b(age|born|birth|dob|nationality|citizen|sex|gender|marital|religion|ic|passport)\b/i;

const PHONE_ALL = new RegExp(PHONE.source, "g");
const HAS_DIGIT = /\d/;
const POSTCODE_WORD = /^(?!(19|20)\d{2}$)(\d{3,}(-\d{4})?|(?=[A-Za-z\d]*\d)(?=[A-Za-z\d]*[A-Za-z])[A-Za-z\d]{2,4})$/;
const LABEL = /^[\p{L}\s()’'":.\-–|/]{0,20}$/u;

export const isLabel = (text: string) => LABEL.test(text.trim()) && !LINK_URL.test(text);

export const phoneNumbers = (item: string) => (item.match(PHONE_ALL) ?? []).filter(isPhoneNumber);

export const isAddress = (item: string) => {
  if (EMAIL.test(item) || LINK_URL.test(item) || PERSONAL_DETAIL.test(item)) return false;
  if (phoneNumbers(item).length) return false;
  return STREET_ADDRESS.test(item) || item.split(/[\s,]+/).some((word) => POSTCODE_WORD.test(word));
};

export const cityOnly = (item: string) => {
  const parts: string[] = [];
  for (const part of item.split(",")) {
    if (STREET_ADDRESS.test(part)) continue;
    const words = part.split(/\s+/).filter((word) => word && !HAS_DIGIT.test(word));
    const city = words.join(" ").replace(/^[\s\-–]+|[\s\-–]+$/g, "");
    if (city) parts.push(city);
  }
  return parts.join(", ");
};

export const isHandledByCode = (item: string) =>
  EMAIL.test(item) || LINK_URL.test(item) || phoneNumbers(item).length > 0 || isAddress(item);
