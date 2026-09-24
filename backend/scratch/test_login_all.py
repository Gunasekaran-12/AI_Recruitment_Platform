import httpx

emails = ['hari@gmail.com', 'admin@gmail.com', 'karthick@gmail.com', 'guna@gmail.com']
for email in emails:
    r = httpx.post('http://127.0.0.1:8000/api/v1/auth/login', json={'email': email, 'password': 'password123'})
    data = r.json()
    role = data.get('user', {}).get('role')
    print(f"[{email}] -> HTTP {r.status_code} | Role: {role}")
