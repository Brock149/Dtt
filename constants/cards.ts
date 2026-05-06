export interface CardDefinition {
  id: string;
  label: string;
  emoji: string;
  imageUri?: string;
}

export interface CardTheme {
  id: string;
  name: string;
  emoji: string;
  cards: CardDefinition[];
}

const foodCards: CardDefinition[] = [
  { id: 'apple', label: 'Apple', emoji: '🍎' },
  { id: 'banana', label: 'Banana', emoji: '🍌' },
  { id: 'fries', label: 'French Fries', emoji: '🍟' },
  { id: 'potato', label: 'Potato', emoji: '🥔' },
  { id: 'juice', label: 'Juice Box', emoji: '🧃' },
  { id: 'soda', label: 'Soda', emoji: '🥤' },
  { id: 'pizza', label: 'Pizza', emoji: '🍕' },
  { id: 'cookie', label: 'Cookie', emoji: '🍪' },
  { id: 'watermelon', label: 'Watermelon', emoji: '🍉' },
  { id: 'cupcake', label: 'Cupcake', emoji: '🧁' },
];

const animalCards: CardDefinition[] = [
  { id: 'dog', label: 'Dog', emoji: '🐶' },
  { id: 'cat', label: 'Cat', emoji: '🐱' },
  { id: 'rabbit', label: 'Rabbit', emoji: '🐰' },
  { id: 'bear', label: 'Bear', emoji: '🐻' },
  { id: 'frog', label: 'Frog', emoji: '🐸' },
  { id: 'lion', label: 'Lion', emoji: '🦁' },
  { id: 'monkey', label: 'Monkey', emoji: '🐵' },
  { id: 'penguin', label: 'Penguin', emoji: '🐧' },
  { id: 'butterfly', label: 'Butterfly', emoji: '🦋' },
  { id: 'fish', label: 'Fish', emoji: '🐟' },
];

const vehicleCards: CardDefinition[] = [
  { id: 'car', label: 'Car', emoji: '🚗' },
  { id: 'truck', label: 'Truck', emoji: '🚛' },
  { id: 'bus', label: 'Bus', emoji: '🚌' },
  { id: 'train', label: 'Train', emoji: '🚂' },
  { id: 'airplane', label: 'Airplane', emoji: '✈️' },
  { id: 'boat', label: 'Boat', emoji: '⛵' },
  { id: 'bicycle', label: 'Bicycle', emoji: '🚲' },
  { id: 'rocket', label: 'Rocket', emoji: '🚀' },
  { id: 'helicopter', label: 'Helicopter', emoji: '🚁' },
  { id: 'tractor', label: 'Tractor', emoji: '🚜' },
];

const shapeCards: CardDefinition[] = [
  { id: 'circle', label: 'Circle', emoji: '🔴' },
  { id: 'square', label: 'Square', emoji: '🟦' },
  { id: 'triangle', label: 'Triangle', emoji: '🔺' },
  { id: 'star', label: 'Star', emoji: '⭐' },
  { id: 'heart', label: 'Heart', emoji: '❤️' },
  { id: 'diamond', label: 'Diamond', emoji: '💎' },
  { id: 'moon', label: 'Moon', emoji: '🌙' },
  { id: 'sun', label: 'Sun', emoji: '☀️' },
  { id: 'cloud', label: 'Cloud', emoji: '☁️' },
  { id: 'rainbow', label: 'Rainbow', emoji: '🌈' },
];

export const THEMES: CardTheme[] = [
  { id: 'food', name: 'Food', emoji: '🍎', cards: foodCards },
  { id: 'animals', name: 'Animals', emoji: '🐶', cards: animalCards },
  { id: 'vehicles', name: 'Vehicles', emoji: '🚗', cards: vehicleCards },
  { id: 'shapes', name: 'Shapes', emoji: '⭐', cards: shapeCards },
];

export const PAIR_OPTIONS = [2, 3, 4, 5, 6, 8, 10] as const;
