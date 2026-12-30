import { Category, Subcategory } from '../types/marketplace';

// Optional reference photo library inside the Admin/Seller Product Form (never injected as fake storefront products)
export const STUDIO_GALLERY_CHOICES = [
  { label: 'Headphones (Navy)', url: '/src/assets/images/prod_headphones_navy_1798559899619.jpg' },
  { label: 'Smartwatch (Teal)', url: '/src/assets/images/prod_smartwatch_teal_1798559899041.jpg' },
  { label: 'Smartphone (Slate)', url: '/src/assets/images/prod_smartphone_slate_1798559901174.jpg' },
  { label: 'Running Sneakers', url: '/src/assets/images/prod_sneakers_runner_1798559899294.jpg' },
  { label: 'Espresso Maker', url: '/src/assets/images/prod_espresso_maker_1798559901306.jpg' },
  { label: 'Commuter Backpack', url: '/src/assets/images/prod_backpack_commuter_1798559899885.jpg' },
];

export const DEFAULT_CATEGORY_SUGGESTIONS: Category[] = [
  { id: 'electronics', name: 'Electronics', slug: 'electronics', description: 'Audio, laptops, cameras, and smart devices', icon: 'Headphones', sortOrder: 1, active: true },
  { id: 'mobiles-tablets', name: 'Mobiles & Tablets', slug: 'mobiles-tablets', description: 'Smartphones, tablets, chargers, and covers', icon: 'Smartphone', sortOrder: 2, active: true },
  { id: 'fashion', name: 'Fashion', slug: 'fashion', description: 'Trending apparel and seasonal collections', icon: 'Shirt', sortOrder: 3, active: true },
  { id: 'mens-fashion', name: "Men's Fashion", slug: 'mens-fashion', description: 'Shirts, trousers, ethnic wear, and jackets', icon: 'Shirt', sortOrder: 4, active: true },
  { id: 'womens-fashion', name: "Women's Fashion", slug: 'womens-fashion', description: 'Dresses, sarees, kurtis, and western wear', icon: 'Sparkles', sortOrder: 5, active: true },
  { id: 'kids-baby', name: 'Kids & Baby', slug: 'kids-baby', description: 'Baby essentials, kids clothing, and gear', icon: 'Baby', sortOrder: 6, active: true },
  { id: 'shoes-footwear', name: 'Shoes & Footwear', slug: 'shoes-footwear', description: 'Sneakers, formal shoes, sandals, and boots', icon: 'Footprints', sortOrder: 7, active: true },
  { id: 'home-kitchen', name: 'Home & Kitchen', slug: 'home-kitchen', description: 'Cookware, dining, decor, and storage', icon: 'Coffee', sortOrder: 8, active: true },
  { id: 'furniture', name: 'Furniture', slug: 'furniture', description: 'Sofas, desks, chairs, beds, and shelving', icon: 'Armchair', sortOrder: 9, active: true },
  { id: 'beauty-personal-care', name: 'Beauty & Personal Care', slug: 'beauty-personal-care', description: 'Skincare, haircare, makeup, and grooming', icon: 'Sparkles', sortOrder: 10, active: true },
  { id: 'grocery-food', name: 'Grocery & Food', slug: 'grocery-food', description: 'Pantry staples, snacks, spices, and beverages', icon: 'ShoppingBasket', sortOrder: 11, active: true },
  { id: 'health-wellness', name: 'Health & Wellness', slug: 'health-wellness', description: 'Supplements, medical monitors, and hygiene', icon: 'HeartPulse', sortOrder: 12, active: true },
  { id: 'sports-fitness', name: 'Sports & Fitness', slug: 'sports-fitness', description: 'Gym gear, yoga mats, cycling, and outdoor sports', icon: 'Dumbbell', sortOrder: 13, active: true },
  { id: 'books-stationery', name: 'Books & Stationery', slug: 'books-stationery', description: 'Books, notebooks, art supplies, and office tools', icon: 'BookOpen', sortOrder: 14, active: true },
  { id: 'toys-games', name: 'Toys & Games', slug: 'toys-games', description: 'Board games, educational toys, and action figures', icon: 'Gamepad2', sortOrder: 15, active: true },
  { id: 'automotive', name: 'Automotive', slug: 'automotive', description: 'Car and bike accessories, helmets, and care', icon: 'Car', sortOrder: 16, active: true },
  { id: 'home-appliances', name: 'Home Appliances', slug: 'home-appliances', description: 'Refrigerators, washers, ACs, and small appliances', icon: 'Tv', sortOrder: 17, active: true },
  { id: 'accessories', name: 'Accessories', slug: 'accessories', description: 'Belts, wallets, sunglasses, and jewelry', icon: 'Gem', sortOrder: 18, active: true },
  { id: 'watches', name: 'Watches', slug: 'watches', description: 'Smartwatches, analog, digital, and luxury watches', icon: 'Watch', sortOrder: 19, active: true },
  { id: 'bags-luggage', name: 'Bags & Luggage', slug: 'bags-luggage', description: 'Backpacks, suitcases, handbags, and travel gear', icon: 'Briefcase', sortOrder: 20, active: true },
  { id: 'other-categories', name: 'Other Categories', slug: 'other-categories', description: 'Specialty items and miscellaneous goods', icon: 'Package', sortOrder: 21, active: true },
];

const SUBCATEGORY_MAP: Record<string, string[]> = {
  electronics: ['Headphones & Earbuds', 'Laptops & Computers', 'Speakers & Soundbars', 'Cameras & Photography', 'Monitors & Accessories', 'Power Banks & Cables'],
  'mobiles-tablets': ['Smartphones', 'Tablets & iPads', 'Mobile Cases & Covers', 'Screen Protectors', 'Chargers & Adapters', 'Bluetooth Accessories'],
  fashion: ['Unisex Apparel', 'Winter Wear', 'Activewear', 'Sunglasses & Eyewear', 'Seasonal Collections'],
  'mens-fashion': ['T-Shirts & Polos', 'Casual & Formal Shirts', 'Jeans & Trousers', 'Ethnic Wear', 'Jackets & Hoodies', 'Innerwear & Sleepwear'],
  'womens-fashion': ['Dresses & Tops', 'Sarees & Kurtis', 'Jeans & Leggings', 'Ethnic Sets', 'Lingerie & Nightwear', 'Winter Outerwear'],
  'kids-baby': ['Baby Care & Diapers', 'Boys Clothing', 'Girls Clothing', 'Infant Wear', 'School Supplies', 'Strollers & Gear'],
  'shoes-footwear': ['Running & Sports Shoes', 'Casual Sneakers', 'Formal Shoes', 'Sandals & Floaters', 'Boots', 'Slippers & Flip-Flops'],
  'home-kitchen': ['Cookware & Utensils', 'Kitchen Storage', 'Coffee & Tea Makers', 'Dining & Serveware', 'Bedding & Linens', 'Home Decor & Lighting'],
  furniture: ['Sofas & Seating', 'Beds & Mattresses', 'Office Chairs & Desks', 'Dining Tables', 'Wardrobes & Storage', 'Outdoor Furniture'],
  'beauty-personal-care': ['Skincare', 'Haircare', 'Makeup & Cosmetics', 'Fragrances', "Men's Grooming", 'Bath & Body'],
  'grocery-food': ['Rice, Flour & Grains', 'Spices & Oils', 'Snacks & Biscuits', 'Tea, Coffee & Drinks', 'Dry Fruits & Nuts', 'Organic & Gourmet'],
  'health-wellness': ['Vitamins & Supplements', 'Fitness Monitors', 'Personal Hygiene', 'First Aid & Safety', 'Ayurveda & Herbal'],
  'sports-fitness': ['Gym Equipment', 'Yoga & Pilates', 'Cricket & Football', 'Badminton & Tennis', 'Cycling Gear', 'Outdoor & Camping'],
  'books-stationery': ['Fiction & Non-Fiction', 'Academic & Exam Prep', 'Notebooks & Diaries', 'Pens & Art Supplies', 'Office Essentials'],
  'toys-games': ['Educational Toys', 'Board Games & Puzzles', 'RC & Electronic Toys', 'Soft Toys', 'Outdoor Play'],
  automotive: ['Helmets & Riding Gear', 'Car Electronics', 'Cleaning & Detailing', 'Seat Covers & Mats', 'Tools & Maintenance'],
  'home-appliances': ['Televisions', 'Refrigerators', 'Washing Machines', 'Air Conditioners', 'Microwaves & Ovens', 'Air Purifiers & Irons'],
  accessories: ['Wallets & Cardholders', 'Belts', 'Sunglasses', 'Fashion Jewelry', 'Hair Accessories', 'Caps & Hats'],
  watches: ['Smartwatches', 'Analog Watches', 'Digital Watches', 'Chronographs', 'Watch Straps'],
  'bags-luggage': ['Laptop Backpacks', 'Travel Suitcases', 'Duffel & Gym Bags', 'Handbags & Totes', 'Sling Bags'],
  'other-categories': ['Gift Cards & Hampers', 'Pet Supplies', 'Musical Instruments', 'Industrial & Tools', 'Miscellaneous'],
};

export const DEFAULT_SUBCATEGORY_SUGGESTIONS: Subcategory[] = Object.entries(
  SUBCATEGORY_MAP
).flatMap(([categoryId, names]) =>
  names.map((name) => {
    const slug = name
      .toLowerCase()
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return {
      id: `${categoryId}__${slug}`.replace(/__/g, '-'),
      categoryId,
      name,
      slug,
      active: true,
    };
  })
);

export const CATEGORY_ATTRIBUTE_HINTS: Record<string, string[]> = {
  electronics: ['Warranty', 'Model', 'Connectivity', 'Color'],
  'mobiles-tablets': ['RAM', 'Storage', 'Color', 'Screen Size', 'Warranty'],
  fashion: ['Size', 'Color', 'Material', 'Fit'],
  'mens-fashion': ['Size', 'Color', 'Fabric', 'Fit'],
  'womens-fashion': ['Size', 'Color', 'Fabric', 'Occasion'],
  'kids-baby': ['Age Group', 'Size', 'Material', 'Safety Standard'],
  'shoes-footwear': ['UK Size', 'Color', 'Material', 'Sole Type'],
  'home-kitchen': ['Material', 'Capacity', 'Color', 'Dimensions'],
  furniture: ['Material', 'Dimensions', 'Color', 'Assembly Required'],
  'beauty-personal-care': ['Volume / Weight', 'Skin Type', 'Ingredients', 'Expiry'],
  'grocery-food': ['Net Weight', 'Shelf Life', 'Diet Type', 'Pack Count'],
  'health-wellness': ['Pack Size', 'Form', 'Dosage', 'Expiry'],
  'sports-fitness': ['Size', 'Weight', 'Material', 'Level'],
  'books-stationery': ['Author', 'Language', 'Pages', 'Binding'],
  'toys-games': ['Age Range', 'Material', 'Battery Required', 'Piece Count'],
  automotive: ['Vehicle Compatibility', 'Material', 'Color', 'Warranty'],
  'home-appliances': ['Capacity', 'Power Rating', 'Energy Rating', 'Warranty'],
  accessories: ['Material', 'Color', 'Size', 'Style'],
  watches: ['Strap Material', 'Dial Color', 'Water Resistance', 'Warranty'],
  'bags-luggage': ['Capacity (L)', 'Material', 'Color', 'Wheels'],
  'other-categories': ['Specification', 'Color', 'Size', 'Weight'],
};
