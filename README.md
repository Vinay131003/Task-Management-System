# Task Management System

---

## Project Overview

The **Task Management System** is a web-based application built with **Node.js** and **MySQL** that allows remote teams to manage tasks efficiently. The system provides secure user authentication, role-based authorization, and CRUD operations for tasks.  

- **Admin** can manage team members and tasks.  
- **Members** can view and update tasks assigned to them.  

This project demonstrates the integration of Node.js and MySQL for real-world role-based task management.

---

## Features

### User Management
- **Admin Registration:** Initially done manually in the database.  
- **Admin Login:** Email & password authentication.  
- **Admin Dashboard:**
  - Add team members (name, email, password, role)  
  - List all members  
- **Member Login:** Email & password authentication.  
- Redirected to member dashboard on success.  

### Task Management
- **Create Task (Admin only):** Title, Description, Due Date, Priority, Assigned User.  
- **View Tasks:**  
  - Admin → View all tasks  
  - Member → View only assigned tasks  
- **Update Task:**  
  - Admin → Update any task (details & status)  
  - Member → Update only task status (e.g., mark as completed)  
- **Delete Task:** Admin can delete tasks; members cannot.  

### Authorization Rules
- **Admin:** Full access to users and tasks.  
- **Member:** Limited access to their own tasks only.  

---

## Technical Stack

### Frontend
- Simple HTML forms for Login, Register, and Task operations  
- Tables/lists for viewing tasks and users  

### Backend
- **Node.js** using the `http` module (no frameworks)  
- Routes: `/login`, `/addUser`, `/addTask`, `/viewTasks`, `/updateTask`, `/deleteTask`  
- Session handling using basic cookies or tokens  

### Database
- **MySQL**  
- Tables:
  - `users` → (id, name, email, password, role)  
  - `tasks` → (id, title, description, due_date, priority, status, assigned_to)  
- Relationship: `tasks.assigned_to` references `users.id`  

### Security & Validation
- Passwords are hashed before storage  
- Input validation: required fields, email format  
- Role-based access checks before each CRUD operation  

---

## Setup & Installation

### 1. Clone the repository
```bash
git clone https://github.com/Vinay131003/Task-Management-System.git
cd Task-Management-System
```

### 2. Install dependencies

```bash
npm install
```

### 3. Setup Database

Create a MySQL database and import taskdb.sql file.

Configure database credentials in db.js.

### 4. Run the server

```bash
node main.js
```

### 5. Access the application

Open your browser and navigate to http://localhost:3000 (or configured port)

---

### Usage

Admin: Login using admin credentials → Add members → Create/View/Update/Delete tasks
Member: Login using member credentials → View assigned tasks → Update task status

---

### Important Notes

Admin registration must be done manually in the database initially.
node_modules/ is excluded from GitHub and should be installed via npm install.
Ensure MySQL service is running and credentials in db.js are correct.
