// Public product queries for the storefront.
// Recommendations are a plain SQL lookup on the products table: no external service is called.
const { productRow } = require("./admin");

const RELATED_MAX = 4;

// Products that share the current product's category, excluding the product itself.
// In-stock items come first, then the best sellers, then catalogue order, so the result is stable.
// Returns null when the product doesn't exist, so the caller can answer 404.
function related(db, productId, limit) {
  const id = String(productId);
  const current = db.prepare("SELECT product_id, category FROM products WHERE product_id = ?").get(id);
  if (!current) return null;
  const n = Math.min(Math.max(parseInt(limit, 10) || 2, 1), RELATED_MAX);
  return db.prepare(`
    SELECT p.*
    FROM products p
    LEFT JOIN (SELECT product_id, SUM(qty) AS sold FROM order_items GROUP BY product_id) s
      ON s.product_id = p.product_id
    WHERE p.category = ? AND p.product_id != ?
    ORDER BY (p.stock_count > 0) DESC, COALESCE(s.sold, 0) DESC, p.product_id
    LIMIT ?
  `).all(current.category, current.product_id, n).map(productRow);
}

module.exports = { related, RELATED_MAX };
