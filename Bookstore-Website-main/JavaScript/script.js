// index-page
let books = [];

// Fetch books from API
async function fetchBooks() {
    try {
        const response = await fetch('/api/books');
        books = await response.json();
        renderBooks();
    } catch (error) {
        console.error('Error fetching books:', error);
    }
}

// Render books in the UI
function renderBooks() {
    const booksContainer = document.querySelector('.row.g-4');
    if (!booksContainer) return;

    booksContainer.innerHTML = books.map((book, index) => `
        <div class="col-md-4 col-sm-6">
            <div class="card h-100 shadow-sm">
                <img src="https://images.unsplash.com/photo-1512820790803-83ca734da794" class="card-img-top" alt="Book">
                <div class="card-body text-center">
                    <h5 class="card-title">${book.title}</h5>
                    <p class="card-text text-muted">By ${book.author}</p>
                    <p class="card-text">₹${book.price}</p>
                    <button class="btn btn-primary" onclick="handlePurchase(${index})">Buy Now</button>
                </div>
            </div>
        </div>
    `).join('');
}

// Add event listeners when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    fetchBooks();
});

// Handle purchase button clicks
function handlePurchase(bookIndex) {
    const book = books[bookIndex];
    if (book.inStock) {
        alert(`Thank you for purchasing "${book.title}" for $${book.price}!`);
    } else {
        alert(`Sorry, "${book.title}" is currently out of stock.`);
    }
}

// login-page

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.querySelector('form');
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');

    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();

        // Basic validation
        if (!validateEmail(emailInput.value)) {
            alert('Please enter a valid email address');
            return;
        }

        if (passwordInput.value.length < 6) {
            alert('Password must be at least 6 characters long');
            return;
        }
        // Call backend login
        fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: emailInput.value, password: passwordInput.value })
        })
        .then(res => res.json().then(data => ({ ok: res.ok, status: res.status, body: data })))
        .then(({ ok, body }) => {
            if (ok) {
                // Save token for authenticated requests
                if (body.token) {
                    localStorage.setItem('authToken', body.token);
                }
                alert('Login successful!');
                window.location.href = 'admin.html';
            } else {
                alert(body.error || 'Login failed');
            }
        })
        .catch(err => {
            console.error('Login error', err);
            alert('Login failed. Please try again.');
        });
    });

    function validateEmail(email) {
        const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return re.test(email);
    }

    function simulateLogin(email, password) {
        // Simulate API call delay
        setTimeout(() => {
            // For demo purposes - in real app, this would be server authentication
            if (email === "demo@example.com" && password === "password123") {
                alert('Login successful!');
                window.location.href = 'index.html';
            } else {
                alert('Invalid credentials. Please try again.');
            }
        }, 1000);
    }
});

//admin-page

document.addEventListener('DOMContentLoaded', () => {
    const bookForm = document.querySelector('form');
    const bookList = document.getElementById('book-list');
    let books = [];

    // Fetch books from API
    async function fetchBooks() {
        try {
            const response = await fetch('/api/books');
            books = await response.json();
            renderBooks();
        } catch (error) {
            console.error('Error fetching books:', error);
        }
    }

    // Handle form submission
    bookForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const titleInput = bookForm.querySelector('input[placeholder="Book Title"]');
        const authorInput = bookForm.querySelector('input[placeholder="Author Name"]');

        if (titleInput.value && authorInput.value) {
            try {
                const token = localStorage.getItem('authToken');
                const response = await fetch('/api/admin/books', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                    },
                    body: JSON.stringify({
                        title: titleInput.value,
                        author: authorInput.value,
                        price: 299, // Default price
                        inStock: true
                    })
                });

                if (response.ok) {
                    titleInput.value = '';
                    authorInput.value = '';
                    fetchBooks();
                } else {
                    const data = await response.json();
                    alert(data.error || 'Failed to add book');
                }
            } catch (error) {
                console.error('Error:', error);
                alert('Failed to add book. Please try again.');
            }
        } else {
            // If API isn't used or offline, add locally
            addBook(titleInput.value, authorInput.value);
            bookForm.reset();
        }
    });

    // Add new book
    function addBook(title, author) {
        const newBook = {
            id: books.length + 1,
            title: title,
            author: author
        };
        books.push(newBook);
        renderBooks();
    }

    // Delete book (calls API if token present)
    async function deleteBook(id) {
        const token = localStorage.getItem('authToken');
        if (token) {
            try {
                const res = await fetch(`/api/admin/books/${id}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (res.ok) {
                    fetchBooks();
                    return;
                } else {
                    const data = await res.json();
                    alert(data.error || 'Failed to delete');
                    return;
                }
            } catch (err) {
                console.error('Delete error', err);
                alert('Failed to delete book');
                return;
            }
        }

        // Fallback: local delete
        books = books.filter(book => book.id !== id);
        renderBooks();
    }

    // Render books table
    function renderBooks() {
        bookList.innerHTML = books.map(book => `
            <tr>
                <td>${book.id}</td>
                <td>${book.title}</td>
                <td>${book.author}</td>
                <td><button class="btn btn-danger btn-sm" onclick="deleteBook(${book.id})">Delete</button></td>
            </tr>
        `).join('');
    }

    // Make deleteBook function global
    window.deleteBook = deleteBook;

    // --- User management (admin) ---
    const userForm = document.getElementById('user-form');
    const userList = document.getElementById('user-list');
    const currentUserEl = document.getElementById('current-user');
    const logoutBtn = document.getElementById('logout-btn');

    async function fetchUsers() {
        const token = localStorage.getItem('authToken');
        if (!token) {
            userList.innerHTML = '<tr><td colspan="4">Not authenticated</td></tr>';
            return;
        }
        try {
            const res = await fetch('/api/admin/users', { headers: { 'Authorization': `Bearer ${token}` } });
            if (!res.ok) {
                const d = await res.json();
                userList.innerHTML = `<tr><td colspan="4">${d.error || 'Failed to load users'}</td></tr>`;
                return;
            }
            const users = await res.json();
            renderUsers(users);
        } catch (err) {
            console.error('fetchUsers', err);
            userList.innerHTML = '<tr><td colspan="4">Error loading users</td></tr>';
        }
    }

    function renderUsers(users) {
        if (!users || users.length === 0) {
            userList.innerHTML = '<tr><td colspan="4">No users found</td></tr>';
            return;
        }
        userList.innerHTML = users.map((u, idx) => `
            <tr>
                <td>${idx + 1}</td>
                <td>${u.email}</td>
                <td>${(u.roles || []).join(', ')}</td>
                <td>
                    <button class="btn btn-sm btn-outline-primary me-2" onclick="toggleAdmin('${u.id}', ${(u.roles || []).includes('admin')})">${(u.roles || []).includes('admin') ? 'Revoke Admin' : 'Make Admin'}</button>
                </td>
            </tr>
        `).join('');
    }

    // Expose toggleAdmin globally for inline onclick
    window.toggleAdmin = async (id, isAdmin) => {
        const token = localStorage.getItem('authToken');
        if (!token) return alert('Not authenticated');
        const roles = isAdmin ? [] : ['admin'];
        try {
            const res = await fetch(`/api/admin/users/${id}/roles`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ roles })
            });
            if (!res.ok) {
                const d = await res.json();
                return alert(d.error || 'Failed to update roles');
            }
            fetchUsers();
        } catch (err) {
            console.error('toggleAdmin', err);
            alert('Failed to update roles');
        }
    };

    if (userForm) {
        userForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('new-user-email').value;
            const password = document.getElementById('new-user-password').value;
            const isAdmin = document.getElementById('new-user-admin').checked;
            const token = localStorage.getItem('authToken');
            if (!token) return alert('Not authenticated');
            try {
                const res = await fetch('/api/admin/users', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ email, password, roles: isAdmin ? ['admin'] : [] })
                });
                const data = await res.json();
                if (!res.ok) return alert(data.error || 'Failed to create user');
                userForm.reset();
                fetchUsers();
            } catch (err) {
                console.error('create user', err);
                alert('Failed to create user');
            }
        });
    }

    async function fetchMe() {
        const token = localStorage.getItem('authToken');
        if (!token) {
            if (currentUserEl) currentUserEl.textContent = '';
            return;
        }
        try {
            const res = await fetch('/api/me', { headers: { 'Authorization': `Bearer ${token}` } });
            if (!res.ok) return;
            const me = await res.json();
            if (currentUserEl) currentUserEl.textContent = `${me.email} (${(me.roles || []).join(',')})`;
        } catch (err) {
            console.error('fetchMe', err);
        }
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            localStorage.removeItem('authToken');
            window.location.href = 'login.html';
        });
    }

    // Initialize admin user list and current user display
    fetchMe();
    fetchUsers();

    // Initial render
    renderBooks();
});

// contact-page

document.addEventListener('DOMContentLoaded', () => {
    const contactForm = document.querySelector('form');
    const nameInput = document.getElementById('name');
    const emailInput = document.getElementById('email');
    const messageInput = document.getElementById('message');

    contactForm.addEventListener('submit', (e) => {
        e.preventDefault();

        // Validate inputs
        if (!validateForm()) {
            return;
        }

        // Simulate form submission
        submitForm({
            name: nameInput.value,
            email: emailInput.value,
            message: messageInput.value
        });
    });

    function validateForm() {
        // Name validation
        if (nameInput.value.length < 2) {
            alert('Please enter a valid name');
            return false;
        }

        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(emailInput.value)) {
            alert('Please enter a valid email address');
            return false;
        }

        // Message validation
        if (messageInput.value.length < 10) {
            alert('Message must be at least 10 characters long');
            return false;
        }

        return true;
    }

    async function submitForm(formData) {
        try {
            const response = await fetch('/api/contact', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(formData)
            });
            
            if (response.ok) {
                alert('Thank you for your message! We will get back to you soon.');
                contactForm.reset();
            } else {
                const data = await response.json();
                alert(data.error || 'Failed to send message. Please try again.');
            }
        } catch (error) {
            console.error('Error:', error);
            alert('Failed to send message. Please check your connection and try again.');
        }
    }
});

// about-page

document.addEventListener('DOMContentLoaded', () => {
    // Add fade-in animation to main content
    const mainContent = document.querySelector('main');
    mainContent.style.opacity = '0';
    mainContent.style.transition = 'opacity 1s ease-in';
    
    setTimeout(() => {
        mainContent.style.opacity = '1';
    }, 200);

    // Add year calculation for company age
    const foundedYear = 2025;
    const currentYear = new Date().getFullYear();
    const companyAge = currentYear - foundedYear;
    
    // Add dynamic stats section
    const statsSection = document.createElement('section');
    statsSection.className = 'container my-5';
    statsSection.innerHTML = `
        <div class="row text-center">
            <div class="col-md-4 mb-3">
                <div class="card shadow-sm">
                    <div class="card-body">
                        <h3 class="counter">${companyAge}</h3>
                        <p>Years of Service</p>
                    </div>
                </div>
            </div>
            <div class="col-md-4 mb-3">
                <div class="card shadow-sm">
                    <div class="card-body">
                        <h3 class="counter">10000</h3>
                        <p>Books Available</p>
                    </div>
                </div>
            </div>
            <div class="col-md-4 mb-3">
                <div class="card shadow-sm">
                    <div class="card-body">
                        <h3 class="counter">5000</h3>
                        <p>Happy Customers</p>
                    </div>
                </div>
            </div>
        </div>
    `;

    // Insert stats section before the footer
    const footer = document.querySelector('footer');
    document.body.insertBefore(statsSection, footer);

    // Add hover effect to image
    const aboutImage = document.querySelector('img');
    aboutImage.addEventListener('mouseover', () => {
        aboutImage.style.transform = 'scale(1.02)';
        aboutImage.style.transition = 'transform 0.3s ease';
    });

    aboutImage.addEventListener('mouseout', () => {
        aboutImage.style.transform = 'scale(1)';
    });
});

//cart-page
document.addEventListener('DOMContentLoaded', () => {
    // Cart data structure
    let cartItems = [
        { id: 1, title: 'The Great Gatsby', author: 'F. Scott Fitzgerald', price: 499, quantity: 1 },
        { id: 2, title: '1984', author: 'George Orwell', price: 299, quantity: 2 }
    ];

    const tbody = document.querySelector('tbody');
    const totalElement = document.querySelector('h5');

    // Update quantity handler
    function handleQuantityChange(e, itemId) {
        const quantity = parseInt(e.target.value);
        if (quantity < 1) {
            e.target.value = 1;
            return;
        }
        
        const item = cartItems.find(item => item.id === itemId);
        if (item) {
            item.quantity = quantity;
            updateTotal();
        }
    }

    // Remove item handler
    function removeItem(itemId) {
        cartItems = cartItems.filter(item => item.id !== itemId);
        renderCart();
        updateTotal();
    }

    // Calculate and update total
    function updateTotal() {
        const total = cartItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        totalElement.textContent = `Total: ₹${total.toLocaleString()}`;
    }

    // Render cart items
    function renderCart() {
        tbody.innerHTML = cartItems.map(item => `
            <tr>
                <td>${item.title}</td>
                <td>${item.author}</td>
                <td>
                    <input type="number" 
                           value="${item.quantity}" 
                           min="1" 
                           class="form-control w-50 mx-auto"
                           onchange="handleQuantityChange(event, ${item.id})"
                           aria-label="Quantity for ${item.title}">
                </td>
                <td>₹${item.price}</td>
                <td>
                    <button class="btn btn-danger btn-sm" 
                            onclick="removeItem(${item.id})">
                        Remove
                    </button>
                </td>
            </tr>
        `).join('');
    }

    // Make functions globally available
    window.handleQuantityChange = handleQuantityChange;
    window.removeItem = removeItem;

    // Initialize cart
    renderCart();
    updateTotal();
});

//checkout-page

document.addEventListener('DOMContentLoaded', () => {
    const checkoutForm = document.querySelector('form');
    
    // Input field validators
    const validators = {
        cardNumber: (value) => /^\d{16}$/.test(value),
        expiry: (value) => /^(0[1-9]|1[0-2])\/([0-9]{2})$/.test(value),
        cvv: (value) => /^\d{3}$/.test(value),
        email: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
        pincode: (value) => /^\d{6}$/.test(value)
    };

    // Format card number with spaces
    const cardInput = document.querySelector('input[placeholder="Card Number"]');
    cardInput.addEventListener('input', (e) => {
        let value = e.target.value.replace(/\s/g, '');
        value = value.replace(/\D/g, '');
        value = value.replace(/(\d{4})/g, '$1 ').trim();
        e.target.value = value;
    });

    // Format expiry date
    const expiryInput = document.querySelector('input[placeholder="Expiry (MM/YY)"]');
    expiryInput.addEventListener('input', (e) => {
        let value = e.target.value.replace(/\D/g, '');
        if (value.length >= 2) {
            value = value.slice(0, 2) + '/' + value.slice(2, 4);
        }
        e.target.value = value;
    });

    // Handle form submission
    checkoutForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const formData = new FormData(checkoutForm);
        const formValues = Object.fromEntries(formData.entries());

        // Validate all fields
        if (!validateForm(formValues)) {
            return;
        }

        // Simulate order processing
        processOrder(formValues);
    });

    function validateForm(values) {
        // Check card number
        if (!validators.cardNumber(values['Card Number'].replace(/\s/g, ''))) {
            alert('Please enter a valid 16-digit card number');
            return false;
        }

        // Check expiry
        if (!validators.expiry(values['Expiry (MM/YY)'])) {
            alert('Please enter a valid expiry date (MM/YY)');
            return false;
        }

        // Check CVV
        if (!validators.cvv(values.CVV)) {
            alert('Please enter a valid 3-digit CVV');
            return false;
        }

        // Check email
        if (!validators.email(values.Email)) {
            alert('Please enter a valid email address');
            return false;
        }

        // Check pincode
        if (!validators.pincode(values.Pincode)) {
            alert('Please enter a valid 6-digit pincode');
            return false;
        }

        return true;
    }

    function processOrder(formData) {
        const submitButton = checkoutForm.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        submitButton.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Processing...';

        // Simulate API call
        setTimeout(() => {
            alert('Order placed successfully! Thank you for shopping with us.');
            window.location.href = 'index.html';
        }, 2000);
    }
});

