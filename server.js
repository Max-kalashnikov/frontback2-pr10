const express = require("express");
const bcrypt = require("bcrypt");
const { nanoid } = require("nanoid");
const jwt = require("jsonwebtoken");
const swaggerJsdoc = require("swagger-jsdoc");
const swaggerUi = require("swagger-ui-express");

const app = express();
const port = 3000;
const passwordRounds = 10;
const jwtSecret = "access_secret";
const refreshSecret = "refresh_secret";
const accessExpiresIn = "15m";
const refreshExpiresIn = "7d";

const users = [];
const products = [];
const refreshTokens = new Set();

app.use(express.json());

app.use((req, res, next) => {
  res.on("finish", () => {
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.path} ${res.statusCode}`
    );
  });
  next();
});

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function parsePrice(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function sanitizeUser(user) {
  return {
    id: user.id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
  };
}

function findUserByEmail(email) {
  return users.find((user) => user.email.toLowerCase() === email.toLowerCase());
}

function findProductById(id) {
  return products.find((product) => product.id === id);
}

async function hashPassword(password) {
  return bcrypt.hash(password, passwordRounds);
}

async function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

function generateAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
    },
    jwtSecret,
    {
      expiresIn: accessExpiresIn,
    }
  );
}

function generateRefreshToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      jti: nanoid(),
    },
    refreshSecret,
    {
      expiresIn: refreshExpiresIn,
    }
  );
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "missing or invalid authorization header" });
  }

  try {
    req.user = jwt.verify(token, jwtSecret);
    next();
  } catch (error) {
    return res.status(401).json({ error: "invalid or expired token" });
  }
}

function validateUserPayload(body) {
  const { email, first_name, last_name, password } = body;

  if (!isNonEmptyString(email)) {
    return "email is required";
  }

  if (!isNonEmptyString(first_name)) {
    return "first_name is required";
  }

  if (!isNonEmptyString(last_name)) {
    return "last_name is required";
  }

  if (!isNonEmptyString(password)) {
    return "password is required";
  }

  return null;
}

function validateProductPayload(body) {
  const { title, category, description, price } = body;

  if (!isNonEmptyString(title)) {
    return "title is required";
  }

  if (!isNonEmptyString(category)) {
    return "category is required";
  }

  if (!isNonEmptyString(description)) {
    return "description is required";
  }

  if (parsePrice(price) === null) {
    return "price must be a non-negative number";
  }

  return null;
}

const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Practice 7 API",
      version: "1.0.0",
      description: "API for user registration, login and products CRUD",
    },
    servers: [
      {
        url: `http://localhost:${port}`,
      },
    ],
    components: {
      schemas: {
        RegisterRequest: {
          type: "object",
          required: ["email", "first_name", "last_name", "password"],
          properties: {
            email: { type: "string", example: "ivan@example.com" },
            first_name: { type: "string", example: "Ivan" },
            last_name: { type: "string", example: "Ivanov" },
            password: { type: "string", example: "qwerty123" },
          },
        },
        LoginRequest: {
          type: "object",
          required: ["email", "password"],
          properties: {
            email: { type: "string", example: "ivan@example.com" },
            password: { type: "string", example: "qwerty123" },
          },
        },
        TokenResponse: {
          type: "object",
          properties: {
            accessToken: { type: "string" },
          },
        },
        TokenPairResponse: {
          type: "object",
          properties: {
            accessToken: { type: "string" },
            refreshToken: { type: "string" },
          },
        },
        ProductRequest: {
          type: "object",
          required: ["title", "category", "description", "price"],
          properties: {
            title: { type: "string", example: "Laptop" },
            category: { type: "string", example: "electronics" },
            description: { type: "string", example: "15-inch notebook" },
            price: { type: "number", example: 74999 },
          },
        },
        Product: {
          allOf: [
            { $ref: "#/components/schemas/ProductRequest" },
            {
              type: "object",
              properties: {
                id: { type: "string", example: "V1StGXR8_Z5jdHi6B-myT" },
              },
            },
          ],
        },
      },
    },
  },
  apis: ["./server.js"],
});

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Register a new user
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegisterRequest'
 *     responses:
 *       201:
 *         description: User created
 *       400:
 *         description: Invalid payload or duplicate email
 */
app.post("/api/auth/register", async (req, res) => {
  const validationError = validateUserPayload(req.body);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const { email, first_name, last_name, password } = req.body;

  if (findUserByEmail(email)) {
    return res.status(400).json({ error: "user with this email already exists" });
  }

  const newUser = {
    id: nanoid(),
    email: email.trim(),
    first_name: first_name.trim(),
    last_name: last_name.trim(),
    password: await hashPassword(password),
  };

  users.push(newUser);

  return res.status(201).json(sanitizeUser(newUser));
});

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Login by email and password
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginRequest'
 *     responses:
 *       200:
 *         description: Login success
 *       400:
 *         description: Invalid payload
 *       401:
 *         description: Invalid credentials
 *       404:
 *         description: User not found
 */
app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;

  if (!isNonEmptyString(email) || !isNonEmptyString(password)) {
    return res.status(400).json({ error: "email and password are required" });
  }

  const user = findUserByEmail(email);
  if (!user) {
    return res.status(404).json({ error: "user not found" });
  }

  const isAuthenticated = await verifyPassword(password, user.password);
  if (!isAuthenticated) {
    return res.status(401).json({ error: "invalid credentials" });
  }

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  refreshTokens.add(refreshToken);

  return res.status(200).json({ accessToken, refreshToken });
});

/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     summary: Get current user by JWT token
 *     tags: [Auth]
 *     parameters:
 *       - in: header
 *         name: Authorization
 *         required: true
 *         schema:
 *           type: string
 *           example: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9
 *     responses:
 *       200:
 *         description: Current user
 *       401:
 *         description: Invalid or missing token
 *       404:
 *         description: User not found
 */
app.get("/api/auth/me", authMiddleware, (req, res) => {
  const user = users.find((currentUser) => currentUser.id === req.user.sub);
  if (!user) {
    return res.status(404).json({ error: "user not found" });
  }

  return res.status(200).json(sanitizeUser(user));
});

/**
 * @swagger
 * /api/auth/refresh:
 *   post:
 *     summary: Refresh access and refresh tokens
 *     tags: [Auth]
 *     parameters:
 *       - in: header
 *         name: x-refresh-token
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: New token pair
 *       400:
 *         description: Refresh token is required
 *       401:
 *         description: Invalid or expired refresh token
 */
app.post("/api/auth/refresh", (req, res) => {
  const refreshToken = req.headers["x-refresh-token"];

  if (!refreshToken || typeof refreshToken !== "string") {
    return res.status(400).json({ error: "refresh token header is required" });
  }

  if (!refreshTokens.has(refreshToken)) {
    return res.status(401).json({ error: "invalid refresh token" });
  }

  try {
    const payload = jwt.verify(refreshToken, refreshSecret);
    const user = users.find((currentUser) => currentUser.id === payload.sub);

    if (!user) {
      return res.status(401).json({ error: "user not found" });
    }

    refreshTokens.delete(refreshToken);

    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);
    refreshTokens.add(newRefreshToken);

    return res.status(200).json({
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    });
  } catch (error) {
    refreshTokens.delete(refreshToken);
    return res.status(401).json({ error: "invalid or expired refresh token" });
  }
});

/**
 * @swagger
 * /api/products:
 *   post:
 *     summary: Create product
 *     tags: [Products]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ProductRequest'
 *     responses:
 *       201:
 *         description: Product created
 *       400:
 *         description: Invalid payload
 *   get:
 *     summary: Get all products
 *     tags: [Products]
 *     responses:
 *       200:
 *         description: Products list
 */
app.route("/api/products")
  .post((req, res) => {
    const validationError = validateProductPayload(req.body);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const { title, category, description, price } = req.body;
    const newProduct = {
      id: nanoid(),
      title: title.trim(),
      category: category.trim(),
      description: description.trim(),
      price: parsePrice(price),
    };

    products.push(newProduct);

    return res.status(201).json(newProduct);
  })
  .get((req, res) => {
    return res.status(200).json(products);
  });

/**
 * @swagger
 * /api/products/{id}:
 *   get:
 *     summary: Get product by id
 *     tags: [Products]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Product found
 *       404:
 *         description: Product not found
 *   put:
 *     summary: Update product by id
 *     tags: [Products]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ProductRequest'
 *     responses:
 *       200:
 *         description: Product updated
 *       400:
 *         description: Invalid payload
 *       404:
 *         description: Product not found
 *   delete:
 *     summary: Delete product by id
 *     tags: [Products]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Product deleted
 *       404:
 *         description: Product not found
 */
app.route("/api/products/:id")
  .get(authMiddleware, (req, res) => {
    const product = findProductById(req.params.id);
    if (!product) {
      return res.status(404).json({ error: "product not found" });
    }

    return res.status(200).json(product);
  })
  .put(authMiddleware, (req, res) => {
    const product = findProductById(req.params.id);
    if (!product) {
      return res.status(404).json({ error: "product not found" });
    }

    const validationError = validateProductPayload(req.body);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    product.title = req.body.title.trim();
    product.category = req.body.category.trim();
    product.description = req.body.description.trim();
    product.price = parsePrice(req.body.price);

    return res.status(200).json(product);
  })
  .delete(authMiddleware, (req, res) => {
    const productIndex = products.findIndex((product) => product.id === req.params.id);
    if (productIndex === -1) {
      return res.status(404).json({ error: "product not found" });
    }

    const [deletedProduct] = products.splice(productIndex, 1);
    return res.status(200).json(deletedProduct);
  });

app.listen(port, () => {
  console.log(`Server started on http://localhost:${port}`);
  console.log(`Swagger docs: http://localhost:${port}/api-docs`);
});
