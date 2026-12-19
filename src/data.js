export const products = [
  { id: 1, name: 'Tomatoes', category: 'Vegetables', price: 80, unit: 'kg', emoji: '🍅', shop: 'Mama Akinyi Fresh Mart', stock: 'Available' },
  { id: 2, name: 'Sukuma Wiki', category: 'Vegetables', price: 20, unit: 'bunch', emoji: '🥬', shop: 'Wanjiku Greens', stock: 'Available' },
  { id: 3, name: 'Red Onions', category: 'Vegetables', price: 120, unit: 'kg', emoji: '🧅', shop: 'Mama Akinyi Fresh Mart', stock: 'Available' },
  { id: 4, name: 'Potatoes', category: 'Vegetables', price: 90, unit: 'kg', emoji: '🥔', shop: 'Githurai Veggie Point', stock: 'Available' },
  { id: 5, name: 'Avocados', category: 'Fruits', price: 15, unit: 'piece', emoji: '🥑', shop: 'Wanjiku Greens', stock: 'Available' },
  { id: 6, name: 'Bananas', category: 'Fruits', price: 10, unit: 'piece', emoji: '🍌', shop: 'Githurai Veggie Point', stock: 'Low stock' },
  { id: 7, name: 'Carrots', category: 'Vegetables', price: 70, unit: 'kg', emoji: '🥕', shop: 'Mama Akinyi Fresh Mart', stock: 'Available' },
  { id: 8, name: 'Green Pepper', category: 'Vegetables', price: 100, unit: 'kg', emoji: '🫑', shop: 'Wanjiku Greens', stock: 'Available' }
]
export const shops = [
  { id: 1, name: 'Mama Akinyi Fresh Mart', initials: 'MA', rating: '4.9', distance: '0.4 km', items: 18, verified: true, color: 'peach' },
  { id: 2, name: 'Wanjiku Greens', initials: 'WG', rating: '4.8', distance: '0.7 km', items: 24, verified: true, color: 'mint' },
  { id: 3, name: 'Githurai Veggie Point', initials: 'GV', rating: '4.7', distance: '1.1 km', items: 15, verified: false, color: 'yellow' }
]
export const sampleOrder = {
  code: 'MBC-2048', customer: 'You', shop: 'Mama Akinyi Fresh Mart',
  status: 'On the way', rider: 'Kevin M.', riderPhone: '07•• ••• 421',
  eta: '12–18 min', total: 365
}