import { useEffect, useState } from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import {
  clearTokens,
  createProduct,
  getAccessToken,
  getCurrentUser,
  getProductById,
  getProducts,
  loginUser,
  registerUser,
  saveTokens,
  updateProduct,
  deleteProduct,
} from "./api";

const emptyProductForm = {
  title: "",
  category: "",
  description: "",
  price: "",
};

function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);

  useEffect(() => {
    async function bootstrap() {
      if (!getAccessToken()) {
        setIsBootstrapping(false);
        return;
      }

      try {
        const user = await getCurrentUser();
        setCurrentUser(user);
      } catch (error) {
        clearTokens();
        setCurrentUser(null);
      } finally {
        setIsBootstrapping(false);
      }
    }

    bootstrap();
  }, []);

  const logout = () => {
    clearTokens();
    setCurrentUser(null);
  };

  if (isBootstrapping) {
    return <div className="screen-center">Загрузка приложения...</div>;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Практическое занятие 10</p>
          <h1>Frontend для аутентификации и товаров</h1>
        </div>
        <nav className="topnav">
          <Link to="/products">Товары</Link>
          {currentUser ? (
            <>
              <span className="user-chip">{currentUser.email}</span>
              <button className="ghost-button" onClick={logout}>
                Выйти
              </button>
            </>
          ) : (
            <>
              <Link to="/login">Вход</Link>
              <Link to="/register">Регистрация</Link>
            </>
          )}
        </nav>
      </header>

      <main className="page-wrap">
        <Routes>
          <Route
            path="/"
            element={<Navigate to={currentUser ? "/products" : "/login"} replace />}
          />
          <Route
            path="/login"
            element={
              <GuestOnly currentUser={currentUser}>
                <LoginPage onLogin={setCurrentUser} />
              </GuestOnly>
            }
          />
          <Route
            path="/register"
            element={
              <GuestOnly currentUser={currentUser}>
                <RegisterPage />
              </GuestOnly>
            }
          />
          <Route
            path="/products"
            element={
              <ProtectedRoute currentUser={currentUser}>
                <ProductsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/products/:id"
            element={
              <ProtectedRoute currentUser={currentUser}>
                <ProductDetailsPage />
              </ProtectedRoute>
            }
          />
        </Routes>
      </main>
    </div>
  );
}

function ProtectedRoute({ currentUser, children }) {
  const location = useLocation();

  if (!currentUser) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}

function GuestOnly({ currentUser, children }) {
  if (currentUser) {
    return <Navigate to="/products" replace />;
  }

  return children;
}

function LoginPage({ onLogin }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const from = location.state?.from || "/products";

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const { accessToken, refreshToken } = await loginUser(form);
      saveTokens(accessToken, refreshToken);
      const user = await getCurrentUser();
      onLogin(user);
      navigate(from, { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Не удалось выполнить вход");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="auth-grid">
      <div className="hero-card">
        <p className="eyebrow">JWT + Refresh Token</p>
        <h2>Вход в систему</h2>
        <p>
          Access-токен подставляется автоматически, а при ошибке `401` клиент пробует
          обновить пару токенов через interceptor.
        </p>
      </div>
      <form className="panel" onSubmit={handleSubmit}>
        <h3>Авторизация</h3>
        <label>
          Email
          <input
            type="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            placeholder="ivan@example.com"
            required
          />
        </label>
        <label>
          Пароль
          <input
            type="password"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            placeholder="qwerty123"
            required
          />
        </label>
        {error ? <p className="error-text">{error}</p> : null}
        <button className="primary-button" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Входим..." : "Войти"}
        </button>
        <p className="hint-text">
          Нет аккаунта? <Link to="/register">Перейти к регистрации</Link>
        </p>
      </form>
    </section>
  );
}

function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    email: "",
    first_name: "",
    last_name: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setIsSubmitting(true);

    try {
      await registerUser(form);
      setSuccess("Пользователь создан. Теперь можно войти.");
      setTimeout(() => navigate("/login"), 800);
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Не удалось выполнить регистрацию");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="auth-grid">
      <div className="hero-card alt">
        <p className="eyebrow">React + Axios</p>
        <h2>Регистрация пользователя</h2>
        <p>
          После регистрации можно выполнить вход и перейти к управлению товарами:
          созданию, просмотру, обновлению и удалению.
        </p>
      </div>
      <form className="panel" onSubmit={handleSubmit}>
        <h3>Новый аккаунт</h3>
        <label>
          Email
          <input
            type="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            required
          />
        </label>
        <label>
          Имя
          <input
            value={form.first_name}
            onChange={(event) => setForm({ ...form, first_name: event.target.value })}
            required
          />
        </label>
        <label>
          Фамилия
          <input
            value={form.last_name}
            onChange={(event) => setForm({ ...form, last_name: event.target.value })}
            required
          />
        </label>
        <label>
          Пароль
          <input
            type="password"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            required
          />
        </label>
        {error ? <p className="error-text">{error}</p> : null}
        {success ? <p className="success-text">{success}</p> : null}
        <button className="primary-button" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Создаём..." : "Зарегистрироваться"}
        </button>
      </form>
    </section>
  );
}

function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(emptyProductForm);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);

  async function loadProducts() {
    setIsLoading(true);
    setError("");

    try {
      const data = await getProducts();
      setProducts(Array.isArray(data) ? data : []);
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Не удалось загрузить товары");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    setError("");
    setIsCreating(true);

    try {
      const newProduct = await createProduct({
        ...form,
        price: Number(form.price),
      });
      setProducts((prev) => [newProduct, ...prev]);
      setForm(emptyProductForm);
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Не удалось создать товар");
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <section className="content-grid">
      <div className="panel">
        <div className="panel-head">
          <div>
            <p className="eyebrow">Управление товарами</p>
            <h2>Список товаров</h2>
          </div>
          <button className="ghost-button" onClick={loadProducts}>
            Обновить
          </button>
        </div>
        {error ? <p className="error-text">{error}</p> : null}
        {isLoading ? (
          <p className="hint-text">Загружаем список...</p>
        ) : products.length === 0 ? (
          <p className="hint-text">Товаров пока нет. Создай первый справа.</p>
        ) : (
          <div className="product-list">
            {products.map((product) => (
              <article className="product-card" key={product.id}>
                <div>
                  <p className="category-badge">{product.category}</p>
                  <h3>{product.title}</h3>
                  <p>{product.description}</p>
                </div>
                <div className="product-footer">
                  <strong>{Number(product.price).toLocaleString("ru-RU")} ₽</strong>
                  <Link className="inline-link" to={`/products/${product.id}`}>
                    Открыть карточку
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <form className="panel accent-panel" onSubmit={handleCreate}>
        <p className="eyebrow">Новый товар</p>
        <h2>Создание</h2>
        <label>
          Название
          <input
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
            required
          />
        </label>
        <label>
          Категория
          <input
            value={form.category}
            onChange={(event) => setForm({ ...form, category: event.target.value })}
            required
          />
        </label>
        <label>
          Описание
          <textarea
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            rows="5"
            required
          />
        </label>
        <label>
          Цена
          <input
            type="number"
            min="0"
            step="0.01"
            value={form.price}
            onChange={(event) => setForm({ ...form, price: event.target.value })}
            required
          />
        </label>
        <button className="primary-button" type="submit" disabled={isCreating}>
          {isCreating ? "Сохраняем..." : "Создать товар"}
        </button>
      </form>
    </section>
  );
}

function ProductDetailsPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [form, setForm] = useState(emptyProductForm);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    async function loadProduct() {
      setIsLoading(true);
      setError("");

      try {
        const product = await getProductById(id);
        setForm({
          title: product.title,
          category: product.category,
          description: product.description,
          price: String(product.price),
        });
      } catch (requestError) {
        setError(requestError.response?.data?.error || "Не удалось загрузить товар");
      } finally {
        setIsLoading(false);
      }
    }

    loadProduct();
  }, [id]);

  async function handleUpdate(event) {
    event.preventDefault();
    setError("");
    setIsSaving(true);

    try {
      await updateProduct(id, {
        ...form,
        price: Number(form.price),
      });
      navigate("/products");
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Не удалось обновить товар");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    setError("");
    setIsDeleting(true);

    try {
      await deleteProduct(id);
      navigate("/products");
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Не удалось удалить товар");
      setIsDeleting(false);
    }
  }

  if (isLoading) {
    return <div className="screen-center">Загрузка товара...</div>;
  }

  return (
    <section className="single-column">
      <form className="panel product-editor" onSubmit={handleUpdate}>
        <div className="panel-head">
          <div>
            <p className="eyebrow">Карточка товара</p>
            <h2>Редактирование по id</h2>
          </div>
          <Link className="inline-link" to="/products">
            Назад к списку
          </Link>
        </div>
        {error ? <p className="error-text">{error}</p> : null}
        <label>
          Название
          <input
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
            required
          />
        </label>
        <label>
          Категория
          <input
            value={form.category}
            onChange={(event) => setForm({ ...form, category: event.target.value })}
            required
          />
        </label>
        <label>
          Описание
          <textarea
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            rows="6"
            required
          />
        </label>
        <label>
          Цена
          <input
            type="number"
            min="0"
            step="0.01"
            value={form.price}
            onChange={(event) => setForm({ ...form, price: event.target.value })}
            required
          />
        </label>
        <div className="button-row">
          <button className="primary-button" type="submit" disabled={isSaving}>
            {isSaving ? "Сохраняем..." : "Обновить товар"}
          </button>
          <button
            className="danger-button"
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
          >
            {isDeleting ? "Удаляем..." : "Удалить товар"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default App;
