const http = require("http");
const db = require("./db");
const qs = require("querystring");
const {
  hashPassword,
  verifyPassword,
  parseCookies,
  createSession,
  getUserByToken,
  destroySession,
} = require("./session");

const PORT = 3000;

function redirect(res, url) {
  res.writeHead(302, { Location: url });
  res.end();
}

function serveLoginPage(msg = "") {
  return `
  <!doctype html>
  <html>
  <head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Login - Task Manager</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
  </head>
  <body class="bg-light">
  <div class="container py-5">
    <div class="row justify-content-center">
      <div class="col-md-5 p-5">
        <div class="card shadow">
          <div class="card-body">
            <h3 class="card-title mb-3 my-4 text-center">Task Manager - Login</h3>
            ${msg ? `<div class="alert alert-info">${msg}</div>` : ""}
            <form class="p-4" method="POST" action="/login">
              <div class="mb-3">
                <label class="form-label">Email</label>
                <input required name="email" class="form-control" type="email" />
              </div>
              <div class="mb-3">
                <label class="form-label">Password</label>
                <input required name="password" class="form-control" type="password" />
              </div>
              <div class="text-center">
              <button class="btn btn-primary">Login</button>
              </div>
            </form>
            <div class=" text-center text-muted small p-4">
              Admin accounts are created by the system admin. Use the admin panel to add members.
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  </body>
  </html>
  `;
}

async function getAllUsers() {
  const [rows] = await db.execute(
    "SELECT id, name, email, role FROM users ORDER BY name"
  );
  return rows;
}

async function getAllTasks() {
  const [rows] = await db.execute(
    `SELECT t.*, u1.name AS created_by_name, u2.name AS assigned_to_name
     FROM tasks t
     LEFT JOIN users u1 ON t.created_by = u1.id
     LEFT JOIN users u2 ON t.assigned_to = u2.id
     ORDER BY t.due_date ASC`
  );
  return rows;
}

// <-- NEW helper to fetch single task for edit
async function getTaskById(id) {
  const [rows] = await db.execute("SELECT * FROM tasks WHERE id = ?", [id]);
  return rows.length ? rows[0] : null;
}
// -->

async function getTasksForUser(userId) {
  const [rows] = await db.execute(
    `SELECT t.*, u1.name AS created_by_name, u2.name AS assigned_to_name
     FROM tasks t
     LEFT JOIN users u1 ON t.created_by = u1.id
     LEFT JOIN users u2 ON t.assigned_to = u2.id
     WHERE t.assigned_to = ?
     ORDER BY t.due_date ASC`,
    [userId]
  );
  return rows;
}

function renderAdminDashboard(
  user,
  users,
  tasks,
  editTask = null,
  message = ""
) {
  const userRows = users
    .map(
      (u) => `
    <tr>
      <td>${u.name}</td><td>${u.email}</td><td>${u.role}</td>
      <td>
        <a href="/deleteUser?id=${u.id}" class="btn btn-sm btn-danger" onclick="return confirm('Delete user?')">Delete</a>
      </td>
    </tr>`
    )
    .join("");

  const taskRows = tasks
    .map(
      (t) => `
    <tr>
      <td>${escapeHtml(t.title)}</td>
      <td>${escapeHtml(t.description || "")}</td>
      <td>${
        t.due_date ? new Date(t.due_date).toISOString().slice(0, 10) : ""
      }</td>
      <td>${t.priority}</td>
      <td>${t.status}</td>
      <td>${t.assigned_to_name || "-"}</td>
      <td>
        <a href="/?editTask=${t.id}" class="btn btn-warning btn-sm">Edit</a>
        <a href="/deleteTask?id=${
          t.id
        }" class="btn btn-danger btn-sm" onclick="return confirm('Delete task?')">Delete</a>
      </td>
    </tr>`
    )
    .join("");

  const assignOptions = users
    .map(
      (u) =>
        `<option value="${u.id}" ${
          editTask && editTask.assigned_to == u.id ? "selected" : ""
        }>${u.name}</option>`
    )
    .join("");

  return `
  <!doctype html>
  <html>
  <head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Admin Dashboard - Task Manager</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
  </head>
  <body class="bg-light">
  <nav class="navbar navbar-expand-lg navbar-dark bg-dark">
    <div class="container-fluid">
      <a class="navbar-brand" href="/">Task Manager</a>
      <div class="d-flex">
        <span class="navbar-text text-white me-3">Welcome, ${escapeHtml(
          user.name
        )} (Admin)</span>
        <a class="btn btn-danger p-2 btn-sm" href="/logout">Logout</a>
      </div>
    </div>
  </nav>

  <div class="container mt-4">
    ${message ? `<div class="alert alert-info">${message}</div>` : ""}

    <div class="row">
      <!-- Add Task (top) - shows Add or Edit depending on editTask -->
      <div class="col-md-6 offset-md-3">
        <div class="card mb-3">
          <div class="card-body">
            <h5 class="card-title my-4 text-center">${
              editTask ? "Edit Task" : "Add Task"
            }</h5>
            <form method="POST" action="${
              editTask ? "/updateTask" : "/addTask"
            }">
              ${
                editTask
                  ? `<input type="hidden" name="id" value="${editTask.id}">`
                  : ""
              }
              <div class="mb-2"><input name="title" class="form-control" placeholder="Title" required value="${
                editTask ? escapeHtml(editTask.title) : ""
              }"></div>
              <div class="mb-2"><input name="description" class="form-control" placeholder="Description" value="${
                editTask ? escapeHtml(editTask.description || "") : ""
              }"></div>
              <div class="mb-2"><input name="due_date" class="form-control" type="date" value="${
                editTask && editTask.due_date
                  ? new Date(editTask.due_date).toISOString().slice(0, 10)
                  : ""
              }"></div>
              <div class="mb-2">
                <select name="priority" class="form-select">
                  <option ${
                    !editTask || editTask.priority === "Low" ? "selected" : ""
                  }>Low</option>
                  <option ${
                    editTask && editTask.priority === "Medium" ? "selected" : ""
                  }>Medium</option>
                  <option ${
                    editTask && editTask.priority === "High" ? "selected" : ""
                  }>High</option>
                </select>
              </div>
              <div class="mb-2">
                <select name="assigned_to" class="form-select">
                  <option value="">-- Assign To (optional) --</option>
                  ${assignOptions}
                </select>
              </div>
              ${
                editTask
                  ? `
                <div class="mb-2">
                  <select name="status" class="form-select">
                    <option ${
                      editTask.status === "To Do" ? "selected" : ""
                    }>To Do</option>
                    <option ${
                      editTask.status === "In Progress" ? "selected" : ""
                    }>In Progress</option>
                    <option ${
                      editTask.status === "Completed" ? "selected" : ""
                    }>Completed</option>
                  </select>
                </div>
              `
                  : ""
              }
              <div class="text-center my-2">    
              <button class="btn ${editTask ? "btn-warning" : "btn-success"}">${
    editTask ? "Update Task" : "Add Task"
  }</button></div>
            </form>
          </div>
        </div>
      </div>

      <!-- Members + Add member form -->
      <div class="col-md-10 offset-md-1 text-center">
        <div class="card mb-3">
          <div class="card-body">
            <h5 class="card-title my-4">Members</h5>
            <form method="POST" action="/admin/addUser" class="mb-3">
              <div class="row g-2">
                <div class="col-md-4"><input name="name" class="form-control" placeholder="Name" required></div>
                <div class="col-md-4"><input name="email" class="form-control" placeholder="Email" required type="email"></div>
                <div class="col-md-4"><input name="password" class="form-control" placeholder="Password" required type="password"></div>
              </div>
              <div class="row g-2 mt-2">
                <div class="col-md-3">
                  <select name="role" class="form-select">
                    <option value="member" selected>Member</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div class="col-md-3">
                  <button class="btn btn-primary">Add Member</button>
                </div>
              </div>
            </form>

            <table class="table">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Action</th></tr></thead>
              <tbody>${userRows}</tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- All Tasks centered below members -->
      <div class="col-md-10 offset-md-1">
        <div class="card">
          <div class="card-body">
            <h5 class="card-title text-center my-4">All Tasks</h5>
            <table class="table table-striped text-center">
              <thead><tr><th>Title</th><th>Description</th><th>Due</th><th>Priority</th><th>Status</th><th>Assigned</th><th>Action</th></tr></thead>
              <tbody>${taskRows}</tbody>
            </table>
          </div>
        </div>
      </div>

    </div>
  </div>
  </body>
  </html>
  `;
}

function renderMemberDashboard(user, tasks, message = "") {
  const rows = tasks
    .map(
      (t) => `
    <tr>
      <td>${escapeHtml(t.title)}</td>
      <td>${escapeHtml(t.description || "")}</td>
      <td>${
        t.due_date ? new Date(t.due_date).toISOString().slice(0, 10) : ""
      }</td>
      <td>${t.priority}</td>
      <td id="status-${t.id}">${t.status}</td>
      <td>
        <select id="sel-${
          t.id
        }" class="form-select form-select-sm" style="width:160px;display:inline-block">
          <option ${t.status === "To Do" ? "selected" : ""}>To Do</option>
          <option ${
            t.status === "In Progress" ? "selected" : ""
          }>In Progress</option>
          <option ${
            t.status === "Completed" ? "selected" : ""
          }>Completed</option>
        </select>
        <button class="btn btn-sm btn-primary" onclick="updateStatus(${
          t.id
        })">Update</button>
      </td>
    </tr>`
    )
    .join("");

  return `
  <!doctype html>
  <html>
  <head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Dashboard - Task Manager</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
  </head>
  <body class="bg-light">
  <nav class="navbar navbar-dark bg-dark">
    <div class="container-fluid">
      <a class="navbar-brand" href="/">Task Manager</a>
      <div class="d-flex">
        <span class="navbar-text text-white me-3">Welcome, ${escapeHtml(
          user.name
        )}</span>
        <a class="btn btn-danger p-2 btn-sm" href="/logout">Logout</a>
      </div>
    </div>
  </nav>

  <div class="container mt-4">
    ${message ? `<div class="alert alert-info">${message}</div>` : ""}
    <div class="card">
      <div class="card-body">
        <h5 class = "text-center my-4">Your Tasks</h5>
        <table class="table table-striped text-center">
          <thead><tr><th>Title</th><th>Description</th><th>Due</th><th>Priority</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    async function updateStatus(taskId) {
      const sel = document.getElementById('sel-' + taskId);
      const status = sel.value;
      const res = await fetch('/updateStatus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: taskId, status })
      });
      if (res.ok) {
        document.getElementById('status-' + taskId).innerText = status;
        alert('Status updated');
      } else {
        alert('Update failed');
      }
    }
  </script>
  </body>
  </html>
  `;
}

function escapeHtml(s) {
  if (!s) return "";
  return String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[
        c
      ])
  );
}

function parseBody(req) {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => resolve(body));
  });
}

// main server
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const path = url.pathname;
    const method = req.method;
    const cookies = parseCookies(req);
    const sessionToken = cookies.sid;
    const currentUser = await getUserByToken(sessionToken);

    if (path === "/" && method === "GET") {
      if (!currentUser) {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(serveLoginPage());
        return;
      }

      // Admin dashboard
      if (currentUser.role === "admin") {
        const users = await getAllUsers();
        const tasks = await getAllTasks();

        let editTask = null;
        const editId = url.searchParams.get("editTask");
        if (editId) {
          editTask = await getTaskById(editId);
        }

        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(renderAdminDashboard(currentUser, users, tasks, editTask));
        return;
      } else {
        // member view
        const tasks = await getTasksForUser(currentUser.id);
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(renderMemberDashboard(currentUser, tasks));
        return;
      }
    }

    // GET login page
    if (path === "/login" && method === "GET") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(serveLoginPage());
      return;
    }

    // POST login
    if (path === "/login" && method === "POST") {
      const body = await parseBody(req);
      const data = new URLSearchParams(body);
      const email = data.get("email");
      const password = data.get("password");

      const [rows] = await db.execute("SELECT * FROM users WHERE email = ?", [
        email,
      ]);
      if (rows.length === 0) {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(serveLoginPage("Invalid credentials"));
        return;
      }
      const user = rows[0];
      const ok = await verifyPassword(password, user.password);
      if (!ok) {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(serveLoginPage("Invalid credentials"));
        return;
      }
      // create session
      const { token } = await createSession(user.id);
      // Set cookie
      res.setHeader(
        "Set-Cookie",
        `sid=${token}; HttpOnly; Path=/; Max-Age=86400`
      );
      redirect(res, "/");
      return;
    }

    // logout
    if (path === "/logout") {
      const cookies = parseCookies(req);
      if (cookies.sid) await destroySession(cookies.sid);
      res.setHeader("Set-Cookie", `sid=; HttpOnly; Path=/; Max-Age=0`);
      redirect(res, "/");
      return;
    }

    // Admin: add user (POST)
    if (path === "/admin/addUser" && method === "POST") {
      if (!currentUser || currentUser.role !== "admin") {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      const body = await parseBody(req);
      const params = new URLSearchParams(body);
      const name = params.get("name");
      const email = params.get("email");
      const password = params.get("password");
      const role = params.get("role") || "member";
      if (!name || !email || !password) {
        redirect(res, "/");
        return;
      }
      const hashed = await hashPassword(password);
      await db.execute(
        "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
        [name, email, hashed, role]
      );
      redirect(res, "/");
      return;
    }

    // Admin: delete user
    if (path === "/deleteUser" && method === "GET") {
      if (!currentUser || currentUser.role !== "admin") {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      const id = url.searchParams.get("id");
      if (id) {
        await db.execute("DELETE FROM users WHERE id = ?", [id]);
      }
      redirect(res, "/");
      return;
    }

    // Add Task (admin)
    if (path === "/addTask" && method === "POST") {
      if (!currentUser || currentUser.role !== "admin") {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      const body = await parseBody(req);
      const params = new URLSearchParams(body);
      const title = params.get("title");
      const description = params.get("description");
      const due_date = params.get("due_date") || null;
      const priority = params.get("priority") || "Medium";
      const assigned_to = params.get("assigned_to") || null;
      await db.execute(
        "INSERT INTO tasks (title, description, due_date, priority, created_by, assigned_to) VALUES (?, ?, ?, ?, ?, ?)",
        [
          title,
          description || null,
          due_date || null,
          priority,
          currentUser.id,
          assigned_to || null,
        ]
      );
      redirect(res, "/");
      return;
    }

    // Delete Task
    if (path === "/deleteTask" && method === "GET") {
      if (!currentUser) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      if (currentUser.role !== "admin") {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      const id = url.searchParams.get("id");
      if (id) await db.execute("DELETE FROM tasks WHERE id = ?", [id]);
      redirect(res, "/");
      return;
    }

    // Update task (admin can update details via POST to /updateTask)
    if (path === "/updateTask" && method === "POST") {
      if (!currentUser) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      const body = await parseBody(req);
      const params = new URLSearchParams(body);
      const id = params.get("id");
      const title = params.get("title");
      const description = params.get("description");
      const due_date = params.get("due_date") || null;
      const priority = params.get("priority") || "Medium";
      const status = params.get("status") || "To Do";
      const assigned_to = params.get("assigned_to") || null;

      // admin can update everything; members should only be allowed to update status of tasks assigned to them
      if (currentUser.role !== "admin") {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }

      await db.execute(
        "UPDATE tasks SET title=?, description=?, due_date=?, priority=?, status=?, assigned_to=? WHERE id=?",
        [
          title,
          description || null,
          due_date || null,
          priority,
          status,
          assigned_to || null,
          id,
        ]
      );
      redirect(res, "/");
      return;
    }

    // Update status (member or admin)
    if (path === "/updateStatus" && method === "POST") {
      const raw = await parseBody(req);
      let payload;
      try {
        payload = JSON.parse(raw);
      } catch (e) {
        res.writeHead(400);
        res.end("Invalid");
        return;
      }
      const id = payload.id;
      const status = payload.status;
      if (!currentUser) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }

      // If member: only update status of tasks assigned to them
      if (currentUser.role === "member") {
        const [rows] = await db.execute(
          "SELECT assigned_to FROM tasks WHERE id = ?",
          [id]
        );
        if (!rows.length || rows[0].assigned_to !== currentUser.id) {
          res.writeHead(403);
          res.end("Forbidden");
          return;
        }
      }
      // update
      await db.execute("UPDATE tasks SET status = ? WHERE id = ?", [
        status,
        id,
      ]);
      res.writeHead(200);
      res.end("OK");
      return;
    }

    // default: 404
    res.writeHead(404);
    res.end("Not found");
  } catch (err) {
    console.error(err);
    res.writeHead(500, { "Content-Type": "text/plain" });
    res.end("Server error");
  }
});

server.listen(PORT, () =>
  console.log("Server running at http://localhost:" + PORT)
);
