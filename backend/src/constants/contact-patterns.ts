export const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/;
export const PHONE = /\+?\d[\d\s().-]{7,}\d/;
export const STREET_ADDRESS =
  /\b\d+[a-z]?,?\s+[\w\s.,'-]{0,40}\b(road|rd|street|st|avenue|ave|lane|drive|jalan|jln|lorong|taman)\b/i;
