from flask import Flask, jsonify, request, send_from_directory
from pymongo import MongoClient
from bson.objectid import ObjectId
from flask_cors import CORS
from dotenv import load_dotenv
from functools import wraps
from werkzeug.security import generate_password_hash, check_password_hash
import jwt
import datetime
import os

# Load .env if present
load_dotenv()

MONGODB_URI = os.environ.get('MONGODB_URI', 'mongodb://localhost:27017')
DB_NAME = os.environ.get('MONGODB_DB', 'bookstore')

client = MongoClient(MONGODB_URI)
db = client[DB_NAME]

books_col = db.books
contacts_col = db.contacts
orders_col = db.orders
users_col = db.users

# Flask app that will serve the existing static site from the parent folder
PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
app = Flask(__name__, static_folder=PROJECT_ROOT, static_url_path='')
CORS(app)

# JWT Config
JWT_SECRET = os.environ.get('JWT_SECRET', 'your-secret-key')  # Change in production!
JWT_EXPIRE_HOURS = 24

def token_required(required_roles=None):
    """
    Decorator to require a valid JWT. Can be used as @token_required or @token_required(['admin']).
    If required_roles is provided, the token must include at least one of those roles.
    """
    # Support using decorator without parentheses
    if callable(required_roles):
        func = required_roles
        required_roles = None

        @wraps(func)
        def wrapper(*args, **kwargs):
            token = request.headers.get('Authorization')
            if not token or not token.startswith('Bearer '):
                return jsonify({'error': 'Token is missing or invalid'}), 401
            try:
                token_value = token.split('Bearer ')[1]
                data = jwt.decode(token_value, JWT_SECRET, algorithms=["HS256"])
                # If roles were required, ensure token has them
                if required_roles and not any(r in data.get('roles', []) for r in required_roles):
                    return jsonify({'error': 'Insufficient role'}), 403
                # attach user info to request context
                request.current_user = data
                return func(*args, **kwargs)
            except Exception:
                return jsonify({'error': 'Token is invalid'}), 401

        return wrapper

    def decorator(func):
        @wraps(func)
        def decorated(*args, **kwargs):
            token = request.headers.get('Authorization')
            if not token or not token.startswith('Bearer '):
                return jsonify({'error': 'Token is missing or invalid'}), 401
            try:
                token_value = token.split('Bearer ')[1]
                data = jwt.decode(token_value, JWT_SECRET, algorithms=["HS256"])
                # If roles were required, ensure token has them
                if required_roles and not any(r in data.get('roles', []) for r in required_roles):
                    return jsonify({'error': 'Insufficient role'}), 403
                # attach user info to request context
                request.current_user = data
                return func(*args, **kwargs)
            except Exception:
                return jsonify({'error': 'Token is invalid'}), 401

        return decorated

    return decorator

# Helper to convert Mongo documents to JSON serializable dicts
def serialize_doc(doc):
    if not doc:
        return None
    doc = dict(doc)
    doc['id'] = str(doc.pop('_id'))
    return doc

# Serve static files (the existing HTML/CSS/JS in the project root)
@app.route('/')
def index():
    return send_from_directory(PROJECT_ROOT, 'index.html')

@app.route('/<path:filename>')
def static_files(filename):
    # Send any file from project root (HTML, CSS, JS, images)
    return send_from_directory(PROJECT_ROOT, filename)

# API: get list of books
@app.route('/api/books', methods=['GET'])
def get_books():
    docs = list(books_col.find())
    return jsonify([serialize_doc(d) for d in docs])

# API: add a book (admin)
@app.route('/api/admin/books', methods=['POST'])
@token_required(['admin'])
def add_book():
    data = request.json or {}
    title = data.get('title')
    author = data.get('author')
    price = data.get('price')
    in_stock = data.get('inStock', True)

    if not title or not author:
        return jsonify({'error': 'title and author are required'}), 400

    new = {
        'title': title,
        'author': author,
        'price': price,
        'inStock': bool(in_stock)
    }
    res = books_col.insert_one(new)
    return jsonify({'id': str(res.inserted_id)}), 201

# API: delete a book (admin)
@app.route('/api/admin/books/<book_id>', methods=['DELETE'])
@token_required(['admin'])
def delete_book(book_id):
    try:
        res = books_col.delete_one({'_id': ObjectId(book_id)})
    except Exception:
        return jsonify({'error': 'invalid id'}), 400
    if res.deleted_count == 0:
        return jsonify({'error': 'not found'}), 404
    return jsonify({'status': 'deleted'})

# API: contact form
@app.route('/api/contact', methods=['POST'])
def contact():
    data = request.json or {}
    name = data.get('name')
    email = data.get('email')
    message = data.get('message')

    if not name or not email or not message:
        return jsonify({'error': 'name, email and message are required'}), 400

    res = contacts_col.insert_one({'name': name, 'email': email, 'message': message})
    return jsonify({'id': str(res.inserted_id)}), 201

# API: simulate login
@app.route('/api/login', methods=['POST'])
def login():
    data = request.json or {}
    email = data.get('email')
    password = data.get('password')

    if not email or not password:
        return jsonify({'error': 'email and password required'}), 400

    user = users_col.find_one({'email': email})

    # If user doesn't exist yet, create one (demo only) with admin role
    if not user:
        password_hash = generate_password_hash(password)
        uid = users_col.insert_one({'email': email, 'password_hash': password_hash, 'roles': ['admin']}).inserted_id
        user = users_col.find_one({'_id': uid})

    # If user exists but has no password_hash, set it now (convenience for demo)
    if user and not user.get('password_hash'):
        users_col.update_one({'_id': user['_id']}, {'$set': {'password_hash': generate_password_hash(password)}})
        user = users_col.find_one({'_id': user['_id']})

    # Verify password
    if not check_password_hash(user.get('password_hash', ''), password):
        return jsonify({'error': 'invalid credentials'}), 401

    # Issue JWT
    payload = {
        'sub': str(user.get('_id')),
        'email': user.get('email'),
        'roles': user.get('roles', ['user']),
        'exp': datetime.datetime.utcnow() + datetime.timedelta(hours=JWT_EXPIRE_HOURS)
    }
    token = jwt.encode(payload, JWT_SECRET, algorithm='HS256')

    return jsonify({'status': 'ok', 'token': token, 'roles': user.get('roles', [])})

# API: checkout / process order
@app.route('/api/checkout', methods=['POST'])
def checkout():
    data = request.json or {}
    billing = data.get('billing')
    payment = data.get('payment')
    cart = data.get('cart')

    if not billing or not payment or not cart:
        return jsonify({'error': 'billing, payment and cart are required'}), 400

    order = {
        'billing': billing,
        'payment': {'cardLast4': str(payment.get('cardNumber', ''))[-4:]},
        'cart': cart,
        'status': 'processing'
    }
    res = orders_col.insert_one(order)
    return jsonify({'orderId': str(res.inserted_id), 'status': 'processing'})


# API: get current user from token
@app.route('/api/me', methods=['GET'])
@token_required
def me():
    # request.current_user is set by decorator
    user_data = getattr(request, 'current_user', None)
    if not user_data:
        return jsonify({'error': 'Not authenticated'}), 401
    # fetch user record if exists
    try:
        uid = user_data.get('sub')
        user = users_col.find_one({'_id': ObjectId(uid)})
        return jsonify({'id': str(user.get('_id')), 'email': user.get('email'), 'roles': user.get('roles', [])})
    except Exception:
        # fallback to token contents
        return jsonify({'email': user_data.get('email'), 'roles': user_data.get('roles', [])})


# Admin: list users
@app.route('/api/admin/users', methods=['GET'])
@token_required(['admin'])
def list_users():
    users = []
    for u in users_col.find():
        users.append({'id': str(u.get('_id')), 'email': u.get('email'), 'roles': u.get('roles', [])})
    return jsonify(users)


# Admin: create a user with roles
@app.route('/api/admin/users', methods=['POST'])
@token_required(['admin'])
def create_user():
    data = request.json or {}
    email = data.get('email')
    password = data.get('password')
    roles = data.get('roles', [])

    if not email or not password:
        return jsonify({'error': 'email and password are required'}), 400

    if users_col.find_one({'email': email}):
        return jsonify({'error': 'user already exists'}), 400

    password_hash = generate_password_hash(password)
    res = users_col.insert_one({'email': email, 'password_hash': password_hash, 'roles': roles})
    return jsonify({'id': str(res.inserted_id), 'email': email, 'roles': roles}), 201


# Admin: update user roles
@app.route('/api/admin/users/<user_id>/roles', methods=['PUT'])
@token_required(['admin'])
def update_user_roles(user_id):
    data = request.json or {}
    roles = data.get('roles')
    if roles is None:
        return jsonify({'error': 'roles is required'}), 400
    try:
        res = users_col.update_one({'_id': ObjectId(user_id)}, {'$set': {'roles': roles}})
    except Exception:
        return jsonify({'error': 'invalid user id'}), 400
    if res.matched_count == 0:
        return jsonify({'error': 'not found'}), 404
    user = users_col.find_one({'_id': ObjectId(user_id)})
    return jsonify({'id': str(user.get('_id')), 'email': user.get('email'), 'roles': user.get('roles', [])})

# Seed sample books if empty
def seed_books():
    if books_col.count_documents({}) == 0:
        sample = [
            { 'title': 'The Great Gatsby', 'author': 'F. Scott Fitzgerald', 'price': 499, 'inStock': True },
            { 'title': '1984', 'author': 'George Orwell', 'price': 299, 'inStock': True },
            { 'title': 'To Kill a Mockingbird', 'author': 'Harper Lee', 'price': 399, 'inStock': True }
        ]
        books_col.insert_many(sample)

if __name__ == '__main__':
    seed_books()
    port = int(os.environ.get('PORT', 5000))
    print(f"Serving site and API on http://0.0.0.0:{port}")
    app.run(host='0.0.0.0', port=port, debug=True)
