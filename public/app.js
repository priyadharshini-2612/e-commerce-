const loginSection = document.getElementById('loginSection');
const productSection = document.getElementById('productSection');
const cartSection = document.getElementById('cartSection');
const paymentSection = document.getElementById('paymentSection');
const orderSection = document.getElementById('orderSection');
const adminSection = document.getElementById('adminSection');
const productList = document.getElementById('productList');
const cartList = document.getElementById('cartList');
const orderList = document.getElementById('orderList');
const userLabel = document.getElementById('userLabel');
const loginButton = document.getElementById('loginButton');
const logoutButton = document.getElementById('logoutButton');
const viewCart = document.getElementById('viewCart');
const closeCart = document.getElementById('closeCart');
const checkoutButton = document.getElementById('checkoutButton');
const submitLogin = document.getElementById('submitLogin');
const emailInput = document.getElementById('emailInput');
const passwordInput = document.getElementById('passwordInput');
const registerName = document.getElementById('registerName');
const registerEmail = document.getElementById('registerEmail');
const registerPassword = document.getElementById('registerPassword');
const submitRegister = document.getElementById('submitRegister');
const searchInput = document.getElementById('searchInput');
const minPriceInput = document.getElementById('minPriceInput');
const maxPriceInput = document.getElementById('maxPriceInput');
const clearFilters = document.getElementById('clearFilters');
const paymentAmount = document.getElementById('paymentAmount');
const cardNumber = document.getElementById('cardNumber');
const cardExpiry = document.getElementById('cardExpiry');
const cardCvv = document.getElementById('cardCvv');
const payButton = document.getElementById('payButton');
const cancelPayment = document.getElementById('cancelPayment');
const cartCount = document.getElementById('cartCount');
const addProductButton = document.getElementById('addProductButton');
const adminName = document.getElementById('adminName');
const adminDescription = document.getElementById('adminDescription');
const adminImage = document.getElementById('adminImage');
const adminPrice = document.getElementById('adminPrice');
const adminStock = document.getElementById('adminStock');
const adminOrdersList = document.getElementById('adminOrdersList');

let currentUser = JSON.parse(localStorage.getItem('shopUser')) || null;
let cart = JSON.parse(localStorage.getItem('shopCart')) || [];
let products = [];
let orders = [];
let filteredProducts = [];

const api = {
  login: '/api/auth/login',
  register: '/api/auth/register',
  products: '/api/products',
  orders: '/api/orders',
  adminOrders: '/api/admin/orders',
  adminOrderStatus: (orderId) => `/api/admin/orders/${orderId}/status`
};

const socket = io();

function updateUI() {
  if (currentUser) {
    userLabel.textContent = `${currentUser.name} (${currentUser.role})`;
    loginButton.classList.add('hidden');
    logoutButton.classList.remove('hidden');
    loginSection.classList.add('hidden');
    orderSection.classList.remove('hidden');
    if (currentUser.role === 'admin') {
      adminSection.classList.remove('hidden');
    } else {
      adminSection.classList.add('hidden');
    }
  } else {
    userLabel.textContent = 'Not logged in';
    loginButton.classList.remove('hidden');
    logoutButton.classList.add('hidden');
    loginSection.classList.remove('hidden');
    orderSection.classList.add('hidden');
    adminSection.classList.add('hidden');
  }
  cartCount.textContent = cart.reduce((sum, item) => sum + item.quantity, 0);
}

function applyFilters() {
  const searchValue = searchInput.value.trim().toLowerCase();
  const minPrice = Number(minPriceInput.value || 0);
  const maxPrice = Number(maxPriceInput.value || Infinity);

  filteredProducts = products.filter((product) => {
    const matchesSearch = product.name.toLowerCase().includes(searchValue) || product.description.toLowerCase().includes(searchValue);
    const matchesMin = product.price >= minPrice;
    const matchesMax = product.price <= maxPrice;
    return matchesSearch && matchesMin && matchesMax;
  });
  renderProducts();
}

async function fetchProducts() {
  const res = await fetch(api.products);
  products = await res.json();
  filteredProducts = products.slice();
  renderProducts();
  if (currentUser && currentUser.role === 'admin') {
    fetchAdminOrders();
  }
}

socket.on('orderCreated', (order) => {
  if (currentUser) {
    if (order.userId === currentUser.id) {
      fetchOrders();
      alert('Your order has been created successfully!');
    }
    if (currentUser.role === 'admin') {
      fetchAdminOrders();
    }
  }
});

socket.on('orderStatusUpdated', (order) => {
  if (currentUser) {
    if (order.userId === currentUser.id) {
      fetchOrders();
      alert(`Order #${order.id} status updated to ${order.status}`);
    }
    if (currentUser.role === 'admin') {
      fetchAdminOrders();
    }
  }
});

function renderProducts() {
  productList.innerHTML = '';
  filteredProducts.forEach((product) => {
    const card = document.createElement('div');
    card.className = 'product-card';
    card.innerHTML = `
      <img src="${product.image || 'https://via.placeholder.com/600x400?text=No+Image'}" alt="${product.name}" />
      <h3>${product.name}</h3>
      <p>${product.description}</p>
      <p class="price-tag">$${product.price.toFixed(2)}</p>
      <p><strong>Stock:</strong> ${product.stock}</p>
      <button ${product.stock === 0 ? 'disabled' : ''}>Add to Cart</button>
    `;
    const button = card.querySelector('button');
    button.addEventListener('click', () => addToCart(product));
    productList.appendChild(card);
  });
}

function addToCart(product) {
  const existing = cart.find((item) => item.id === product.id);
  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({ ...product, quantity: 1 });
  }
  localStorage.setItem('shopCart', JSON.stringify(cart));
  updateUI();
  alert('Added to cart');
}

function renderCart() {
  cartList.innerHTML = '';
  if (cart.length === 0) {
    cartList.innerHTML = '<p>Your cart is empty.</p>';
    return;
  }
  cart.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'card';
    row.innerHTML = `
      <h3>${item.name}</h3>
      <p>Quantity: ${item.quantity}</p>
      <p>Price: $${item.price.toFixed(2)} each</p>
      <p>Subtotal: $${(item.price * item.quantity).toFixed(2)}</p>
      <button class="danger">Remove</button>
    `;
    row.querySelector('button').addEventListener('click', () => {
      cart = cart.filter((cartItem) => cartItem.id !== item.id);
      localStorage.setItem('shopCart', JSON.stringify(cart));
      renderCart();
      updateUI();
    });
    cartList.appendChild(row);
  });
}

async function fetchOrders() {
  if (!currentUser) {
    orderList.innerHTML = '<p>Please log in to see orders.</p>';
    return;
  }
  const res = await fetch(`${api.orders}?userId=${currentUser.id}`);
  const userOrders = await res.json();
  orderList.innerHTML = '';
  if (userOrders.length === 0) {
    orderList.innerHTML = '<p>No orders yet.</p>';
    return;
  }
  userOrders.forEach((order) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <h3>Order #${order.id}</h3>
      <p>Status: ${order.status}</p>
      <p>Total: $${order.total.toFixed(2)}</p>
      <p>Date: ${new Date(order.createdAt).toLocaleString()}</p>
      <div>${order.items.map(item => `<div>${item.name} x ${item.quantity}</div>`).join('')}</div>
    `;
    orderList.appendChild(card);
  });
}

async function fetchAdminOrders() {
  if (!currentUser || currentUser.role !== 'admin') {
    adminOrdersList.innerHTML = '<p>Admin only.</p>';
    return;
  }
  const res = await fetch(`${api.adminOrders}?role=${currentUser.role}`);
  orders = await res.json();
  renderAdminOrders();
}

function renderAdminOrders() {
  adminOrdersList.innerHTML = '';
  if (!orders.length) {
    adminOrdersList.innerHTML = '<p>No orders yet.</p>';
    return;
  }
  orders.forEach((order) => {
    const row = document.createElement('div');
    row.className = 'card';
    row.innerHTML = `
      <h4>Order #${order.id}</h4>
      <p><strong>User:</strong> ${order.userName}</p>
      <p><strong>Total:</strong> $${order.total.toFixed(2)}</p>
      <p><strong>Status:</strong>
        <select data-order-id="${order.id}">
          <option value="Processing" ${order.status === 'Processing' ? 'selected' : ''}>Processing</option>
          <option value="Confirmed" ${order.status === 'Confirmed' ? 'selected' : ''}>Confirmed</option>
          <option value="Shipped" ${order.status === 'Shipped' ? 'selected' : ''}>Shipped</option>
          <option value="Delivered" ${order.status === 'Delivered' ? 'selected' : ''}>Delivered</option>
          <option value="Cancelled" ${order.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
        </select>
      </p>
      <div>${order.items.map(item => `<div>${item.name} x ${item.quantity}</div>`).join('')}</div>
      <button class="secondary" data-update-id="${order.id}">Update Status</button>
    `;
    const select = row.querySelector('select');
    const button = row.querySelector('button');
    button.addEventListener('click', () => updateOrderStatus(order.id, select.value));
    adminOrdersList.appendChild(row);
  });
}

async function updateOrderStatus(orderId, status) {
  const res = await fetch(api.adminOrderStatus(orderId), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, role: currentUser.role })
  });
  if (!res.ok) {
    alert('Could not update order');
    return;
  }
  const updated = await res.json();
  alert(`Order #${updated.id} status changed to ${updated.status}`);
  fetchAdminOrders();
}

async function handleLogin() {
  const email = emailInput.value.trim();
  const password = passwordInput.value.trim();
  if (!email || !password) {
    alert('Enter email and password');
    return;
  }
  const res = await fetch(api.login, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  if (!res.ok) {
    alert('Login failed');
    return;
  }
  currentUser = await res.json();
  localStorage.setItem('shopUser', JSON.stringify(currentUser));
  emailInput.value = '';
  passwordInput.value = '';
  updateUI();
  fetchOrders();
  alert(`Logged in as ${currentUser.name}`);
}

async function handleRegister() {
  const name = registerName.value.trim();
  const email = registerEmail.value.trim();
  const password = registerPassword.value.trim();
  if (!name || !email || !password) {
    alert('Complete all registration fields');
    return;
  }
  const res = await fetch(api.register, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password })
  });
  if (!res.ok) {
    const error = await res.json();
    alert(error.message || 'Registration failed');
    return;
  }
  const user = await res.json();
  currentUser = user;
  localStorage.setItem('shopUser', JSON.stringify(currentUser));
  registerName.value = '';
  registerEmail.value = '';
  registerPassword.value = '';
  updateUI();
  fetchOrders();
  alert(`Registered and logged in as ${currentUser.name}`);
}

function handleLogout() {
  currentUser = null;
  localStorage.removeItem('shopUser');
  updateUI();
  orderList.innerHTML = '';
}

function showSection(section) {
  cartSection.classList.add('hidden');
  if (section === 'cart') {
    cartSection.classList.remove('hidden');
    renderCart();
  }
}

async function checkout() {
  if (!currentUser) {
    alert('Login before checkout');
    return;
  }
  if (cart.length === 0) {
    alert('Cart is empty');
    return;
  }
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  paymentAmount.textContent = `$${total.toFixed(2)}`;
  cartSection.classList.add('hidden');
  paymentSection.classList.remove('hidden');
}

async function handlePayment() {
  const card = cardNumber.value.trim();
  const expiry = cardExpiry.value.trim();
  const cvv = cardCvv.value.trim();
  if (!card || !expiry || !cvv) {
    alert('Complete payment details');
    return;
  }
  if (card.length < 15 || cvv.length < 3) {
    alert('Enter valid card information');
    return;
  }
  const res = await fetch(api.orders, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user: currentUser, cart })
  });
  if (!res.ok) {
    alert('Payment failed');
    return;
  }
  const order = await res.json();
  cart = [];
  localStorage.setItem('shopCart', JSON.stringify(cart));
  renderCart();
  updateUI();
  fetchOrders();
  paymentSection.classList.add('hidden');
  cardNumber.value = '';
  cardExpiry.value = '';
  cardCvv.value = '';
  alert(`Payment successful. Order #${order.id}`);
}

function cancelPaymentProcess() {
  paymentSection.classList.add('hidden');
  cartSection.classList.remove('hidden');
}

async function addProduct() {
  if (!currentUser || currentUser.role !== 'admin') {
    alert('Admin only');
    return;
  }
  const name = adminName.value.trim();
  const description = adminDescription.value.trim();
  const image = adminImage.value.trim();
  const price = Number(adminPrice.value);
  const stock = Number(adminStock.value);
  if (!name || !description || !price || !stock) {
    alert('Complete all fields');
    return;
  }
  const res = await fetch(api.products, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description, image, price, stock, role: currentUser.role })
  });
  if (!res.ok) {
    alert('Could not add product');
    return;
  }
  adminName.value = '';
  adminDescription.value = '';
  adminImage.value = '';
  adminPrice.value = '';
  adminStock.value = '';
  fetchProducts();
  alert('Product added');
}

loginButton.addEventListener('click', () => {
  loginSection.classList.toggle('hidden');
});
logoutButton.addEventListener('click', handleLogout);
viewCart.addEventListener('click', () => showSection('cart'));
closeCart.addEventListener('click', () => cartSection.classList.add('hidden'));
checkoutButton.addEventListener('click', checkout);
payButton.addEventListener('click', handlePayment);
cancelPayment.addEventListener('click', cancelPaymentProcess);
submitLogin.addEventListener('click', handleLogin);
submitRegister.addEventListener('click', handleRegister);
searchInput.addEventListener('input', applyFilters);
minPriceInput.addEventListener('input', applyFilters);
maxPriceInput.addEventListener('input', applyFilters);
clearFilters.addEventListener('click', () => {
  searchInput.value = '';
  minPriceInput.value = '';
  maxPriceInput.value = '';
  filteredProducts = products.slice();
  renderProducts();
});
addProductButton.addEventListener('click', addProduct);

updateUI();
fetchProducts();
fetchOrders();
