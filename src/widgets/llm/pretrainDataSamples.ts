// P10.B1: example documents for the filter playground. All written for this lesson (none is scraped text).
export type Sample = { id: string; label: string; text: string };

export const SAMPLES: Sample[] = [
  {
    id: 'prose',
    label: 'Prose',
    text: `A cactus stores water in its thick stem, so it does not need much care. Water it only when the soil is completely dry. Most cacti like bright light, and a sunny window is a good place for one.
When the roots fill the pot, move the plant to a pot that is a little larger. Wear gloves, because the spines can break off in your skin and are hard to see.`,
  },
  {
    id: 'page',
    label: 'Shop page',
    text: `Home | About us | Shop | Cart (0)
Welcome to our small garden shop.
We grow herbs, tomatoes and flowers on a farm near the river and sell them every Saturday.
All plants are watered by hand and checked by a gardener before they are sold.
Please call us if you need help choosing the right plant for your balcony or your kitchen.
Share on Facebook 3 likes
We use cookies. Read our privacy policy.
Our opening hours change in the winter, so ask before you drive out to see us.
Copyright 2024 Example Garden Shop`,
  },
  {
    id: 'spam',
    label: 'Keyword spam',
    text: `cheap shoes best shoes buy shoes online shoes sale discount shoes cheap shoes best price shoes free shipping shoes cheap shoes best shoes buy shoes online shoes sale discount shoes cheap shoes best price shoes free shipping shoes cheap shoes best shoes buy shoes online shoes sale discount shoes cheap shoes best price shoes free shipping shoes cheap shoes best shoes buy shoes online shoes sale`,
  },
  {
    id: 'repeat',
    label: 'Repeated line',
    text: `Subscribe to our newsletter today.
The shop opens at nine in the morning and closes at six in the evening on weekdays.
Subscribe to our newsletter today.
Delivery usually takes between two and four working days, depending on where you live.
Subscribe to our newsletter today.
Subscribe to our newsletter today.
Returns are free for thirty days if the item is unused and still in its original box.
Subscribe to our newsletter today.`,
  },
  {
    id: 'code',
    label: 'Code page',
    text: `This function adds two numbers and returns the result to the caller of the function.
function add(a, b) {
  return a + b;
}
The same idea works for strings, but then the plus sign joins the two pieces of text together.
Always test the function with a few small inputs before you use it in a larger program.`,
  },
  {
    id: 'lorem',
    label: 'Placeholder',
    text: `Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.
Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.`,
  },
  {
    id: 'teasers',
    label: 'Teasers',
    text: `• Ten ways to save money on your next trip...
• You will not believe what happened next...
• The simple trick that gardeners love...
• Why this old recipe is back again...
• Five books you should read this winter...
• What the weather will do this weekend...`,
  },
];
