export const SHOP_FIELDS = [
  ['name', 'Shop name'],
  ['phone', 'Phone'],
  ['address', 'Address'],
  ['gstin', 'GSTIN'],
  ['footer', 'Receipt footer'],
];
export const MONEY_KEYS = ['loyaltyStep', 'incentiveStep', 'pointValue'];
export const NUMBERS = [
  ['loyaltyStep', 'Loyalty: spend per step ₹'],
  ['loyaltyPer', 'Loyalty: points per step'],
  ['giftPoints', 'Points for a gift'],
  ['incentiveStep', 'Incentive: sales per step ₹'],
  ['incentivePer', 'Incentive: points per step'],
  ['pointValue', '₹ paid per incentive point'],
  ['maxCashierDiscount', 'Highest cashier discount %'],
];
export const WHATSAPP_FIELDS = [
  ['countryCode', 'Country code'],
  ['waPhoneId', 'Phone number ID'],
  ['waBillTemplate', 'Bill template name'],
  ['waOfferTemplate', 'Offer template name'],
  ['waGiftTemplate', 'Gift template name'],
  ['waLanguage', 'Template language code'],
];
export const CHECKS = [
  ['taxInclusive', 'Selling prices already include GST'],
  ['excludeTaxFromPoints', 'Leave GST out of loyalty and incentive points'],
  ['allowZeroStock', 'Allow selling when stock is zero'],
  ['allowNegativePoints', 'Allow a negative points balance after returns'],
  ['autoSendBill', 'Send the bill on WhatsApp after each sale (needs WhatsApp connected)'],
];

// Shrink the logo in the browser so it stays small in the database.
export const shrinkImage = (file) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 300 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = image.width * scale;
      canvas.height = image.height * scale;
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(image.src);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('That file is not an image'));
    image.src = URL.createObjectURL(file);
  });
