/** Xeon Net's own software products, shown on /software. Add a new version here when an installer is published in public/downloads. */

export type Release = {
  version: string;
  date: string;            // YYYY-MM-DD
  file: string;            // path under xeonnet.site
  sizeMb: number;
  sha256: string;
  signed: boolean;
  notes: string[];
};

export type Product = {
  slug: string;
  name: string;
  tagline: string;
  summary: string;
  platform: string;
  /** Microsoft Store listing: null until the app is live in the Store */
  storeUrl: string | null;
  storeStatus: string;
  release: Release;
  features: { title: string; text: string }[];
  screens: { src: string; alt: string; caption: string }[];
  steps: { title: string; text: string }[];
  plans: { name: string; text: string }[];
  requirements: [string, string][];
  faqs: [string, string][];
};

export const software: Product[] = [
  {
    slug: "xeonnet-pos",
    name: "XeonNet POS",
    tagline: "POS, barcode stickers, stock and accounts for shops",
    summary:
      "Fast billing with a barcode scanner, barcode stickers, stock in by scanning, sale returns, user rights and daily reports. Works without internet, on one computer or several counters.",
    platform: "Windows 10 and 11, 64-bit",
    storeUrl: "https://apps.microsoft.com/detail/9PBXWLQB09HS",
    storeStatus: "Available on the Microsoft Store",
    release: {
      version: "1.4.1",
      date: "2026-12-05",
      file: "https://drive.usercontent.google.com/download?id=1dWZIVVIPyK_xR0krem3Ftptmdg0Uu6Z-&export=download&confirm=t",
      sizeMb: 81,
      sha256: "d036112e6d82634c6238c6079b1f0aa22e781dfedeba5215bc7a17f8eb8a59f9",
      signed: false,
      notes: [
        "Loose items: sell cigarette sticks from packs or perfume and flavour by the ml, with stock taken from the pack automatically",
        "Free demo: try the software in your own shop for a few days with no license key",
        "Hold a bill while you scan for the next customer",
        "Edit and delete item categories",
        "Reset test data: clear demo entries before real work starts",
        "Automatic in-app updates from Xeon Net",
      ],
    },
    features: [
      { title: "Fast billing", text: "Scan items or search by name, hold up to 9 bills, discount, cash and bank in one bill, and a receipt on 58 or 80 mm printers. Every action has a shortcut key, such as F10 for cash tender." },
      { title: "Barcode stickers", text: "Use the factory barcode or let the software make one. Print stickers in any size, with or without the price." },
      { title: "Stock in by scanning", text: "Stick the labels, scan every piece and the stock is added. New barcodes can become new items on the spot." },
      { title: "Sale returns", text: "Return against a bill or without one. The bill discount is shared on each piece, stock comes back, and a return receipt is printed." },
      { title: "User rights", text: "Admin, manager and cashier roles. Removing a scanned item, cancelling a bill or a cashier's return needs a supervisor password." },
      { title: "Every change recorded", text: "User history shows who did what, at which counter, with date and time. Item history keeps every price and name change." },
      { title: "Loose items from packs", text: "Sell a pack of 20 cigarettes as single sticks, or a bottle as 1 ml, 2 ml and 5 ml. Each loose item has its own price, and stock is taken from the pack automatically. Stock shows as, for example, 2 packs + 10 sticks." },
      { title: "Hold a bill", text: "Park a bill while you scan for the next customer, then come back to it. Held bills show the customer name." },
      { title: "Several counters", text: "One Main PC keeps the data and other counters connect over the shop network. Stock stays the same on every counter, even without internet." },
      { title: "Reports and accounts", text: "Daily sale, cash, bank, discount, profit, returns, user-wise sale and low stock. Double-entry accounts are kept in the background." },
      { title: "Your data is safe", text: "Data stays on your own computer. A backup is made every day, and you can export a backup to a USB drive." },
    ],
    screens: [
      { src: "/img/software/xeonnet-pos/pos.webp", alt: "XeonNet POS billing screen with three items on a bill", caption: "Point of sale: scan, discount and cash tender" },
      { src: "/img/software/xeonnet-pos/loose-item.webp", alt: "Item form with a loose cigarette item sold from a pack of 20", caption: "Loose items: sell sticks or ml, stock comes from the pack" },
      { src: "/img/software/xeonnet-pos/hold-bill.webp", alt: "POS with one held bill and a new bill open", caption: "Hold a bill and serve the next customer" },
      { src: "/img/software/xeonnet-pos/free-demo.webp", alt: "Activation screen with the Start free demo form", caption: "Start a free demo with your shop name and phone" },
      { src: "/img/software/xeonnet-pos/demo-banner.webp", alt: "POS screen with a free demo banner showing days left", caption: "Demo banner with days left and a Buy license button" },
      { src: "/img/software/xeonnet-pos/items.webp", alt: "Items and stickers screen with barcodes, prices and stock", caption: "Items, barcodes and sticker printing" },
      { src: "/img/software/xeonnet-pos/return.webp", alt: "Sale return screen against a bill", caption: "Sale return against a bill" },
      { src: "/img/software/xeonnet-pos/report.webp", alt: "Daily report with sale, cash, profit and returns", caption: "Daily report with returns and cash in drawer" },
      { src: "/img/software/xeonnet-pos/subscription.webp", alt: "Subscription screen with plan and days left", caption: "Subscription, renewal and support" },
    ],
    steps: [
      { title: "Download and install", text: "Run the installer on the shop's main computer. No admin password is needed." },
      { title: "Enter your license key or start the free demo", text: "Get the key from Xeon Net, or tap Start free demo with your name and phone number. The first activation needs an internet connection." },
      { title: "Set up the Main PC", text: "Choose Main PC and create the admin account. Add other counters with the same key." },
      { title: "Add items and start selling", text: "Add items or scan them in, print stickers, choose your receipt printer and start billing." },
    ],
    plans: [
      { name: "Free demo", text: "Try it in your shop with the free demo, with no license key needed." },
      { name: "Monthly", text: "Pay every month. Stop when you want." },
      { name: "Yearly", text: "Pay once a year." },
      { name: "Lifetime", text: "One payment, no renewal." },
    ],
    requirements: [
      ["Windows", "Windows 10 or 11, 64-bit"],
      ["Processor", "Dual-core 1.5 GHz or better"],
      ["Memory", "4 GB RAM (8 GB recommended)"],
      ["Disk space", "500 MB free"],
      ["Internet", "Needed for the first activation, then at least once a week"],
      ["Hardware", "Any USB barcode scanner, 58 or 80 mm thermal receipt printer, label printer for stickers"],
    ],
    faqs: [
      ["Does it work without internet?", "Yes. Billing, stock and reports work offline. The license is checked online from time to time, and the software keeps working for 7 days without internet."],
      ["How many computers can I use?", "Your plan sets the number of computers. One computer is the Main PC and the others connect to it over the shop's network."],
      ["Which barcode scanners and printers work?", "Any USB barcode scanner that types like a keyboard, any Windows thermal receipt printer (58 or 80 mm) and label printers for stickers."],
      ["Where is my data kept?", "On your own Main PC, with a daily backup. The license check only sends the license key, a computer ID, the computer name and the software version to Xeon Net."],
      ["Can the software show my shop's name and logo?", "Yes. Your shop's name, logo, address and receipt message are set with your license and appear on the screen, receipts and stickers."],
      ["Windows says \"Windows protected your PC\". What do I do?", "This installer is not code-signed yet, so Windows SmartScreen may show this warning. Click \"More info\" and then \"Run anyway\". The Microsoft Store version does not show this warning. You can check the file with its SHA-256 code below."],
    ],
  },
];

export const getSoftware = (slug: string) => software.find((s) => s.slug === slug);
