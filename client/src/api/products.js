import initialProducts from "../data/products";
import API_BASE_URL from "../config/api";


const API_BASE =
    `${API_BASE_URL}/api/products`;


/*
 * ---------------------------------------------------------
 * NORMALIZE PRODUCT
 * ---------------------------------------------------------
 */
export const normalizeProduct =
    (product) => {
        if (!product) {
            return null;
        }


        const images =
            Array.isArray(product.images)
                ? product.images
                : Array.isArray(product.imageUrls)
                    ? product.imageUrls
                    : product.image
                        ? [product.image]
                        : [];


        const sellingPrice =
            Number(
                product.discountPrice ??
                product.price ??
                product.originalPrice ??
                0
            );


        const originalPrice =
            Number(
                product.oldPrice ??
                product.originalPrice ??
                product.price ??
                sellingPrice
            );


        return {
            ...product,

            /*
             * MongoDB _id is the most reliable frontend ID.
             */
            id:
                product._id ??
                product.id ??
                product.productId,

            mongoId:
                product._id ??
                null,

            productId:
                product.productId ??
                product._id ??
                product.id,

            name:
                product.name ||
                product.productName ||
                product.title ||
                "Product",

            productName:
                product.productName ||
                product.name ||
                product.title ||
                "Product",

            title:
                product.title ||
                product.name ||
                product.productName ||
                "",

            price:
                sellingPrice,

            discountPrice:
                sellingPrice,

            oldPrice:
                originalPrice,

            originalPrice:
                originalPrice,

            image:
                product.image ||
                images[0] ||
                "",

            images:
                images,

            imageUrls:
                images,

            stock:
                typeof product.stock === "object" && product.stock !== null
                    ? Number(product.stock.quantity ?? product.stock.count ?? product.stock.stock ?? 0)
                    : Number(product.stock ?? 0),

            options:
                product.options || {},

            colorImages:
                product.colorImages ||
                product.imagesByColor ||
                {},

            storagePrices:
                product.storagePrices ||
                product.storagePricing ||
                {}
        };
    };


/*
 * In-memory cache for products to enable instantaneous search
 * results restoration when returning from product details.
 */
let productsCache = null;

export function getCachedProducts() {
    return productsCache;
}

export function clearProductsCache() {
    productsCache = null;
}

/*
 * ---------------------------------------------------------
 * GET ALL PRODUCTS
 * ---------------------------------------------------------
 */
export async function getProducts(forceRefresh = false) {
    if (productsCache && !forceRefresh) {
        // Trigger background re-validation silently
        fetch(API_BASE)
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (Array.isArray(data?.products)) {
                    productsCache = data.products.map(normalizeProduct);
                }
            })
            .catch(() => {});

        return productsCache;
    }

    const response =
        await fetch(
            API_BASE
        );

    const data =
        await response.json();

    if (!response.ok) {
        throw new Error(
            data.message ||
            "Unable to load products"
        );
    }

    const normalized = Array.isArray(
        data.products
    )
        ? data.products.map(
            normalizeProduct
        )
        : [];

    productsCache = normalized;
    return normalized;
}



/*
 * ---------------------------------------------------------
 * GET SINGLE PRODUCT
 * ---------------------------------------------------------
 */
export async function getProduct(
    id
) {
    const response =
        await fetch(
            `${API_BASE}/${encodeURIComponent(id)}`
        );


    const data =
        await response.json();


    if (!response.ok) {
        throw new Error(
            data.message ||
            "Product not found"
        );
    }


    return normalizeProduct(
        data.product
    );
}


/*
 * ---------------------------------------------------------
 * CREATE PRODUCT
 * ---------------------------------------------------------
 */
export async function createProduct(
    product
) {
    const response =
        await fetch(
            API_BASE,
            {
                method:
                    "POST",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body:
                    JSON.stringify(
                        product
                    )
            }
        );


    const data =
        await response.json();


    if (!response.ok) {
        throw new Error(
            data.message ||
            "Unable to create product"
        );
    }


    clearProductsCache();
    return normalizeProduct(
        data.product
    );
}


/*
 * ---------------------------------------------------------
 * UPDATE PRODUCT
 * ---------------------------------------------------------
 */
export async function updateProduct(
    id,
    product
) {
    const response =
        await fetch(
            `${API_BASE}/${encodeURIComponent(id)}`,
            {
                method:
                    "PUT",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body:
                    JSON.stringify(
                        product
                    )
            }
        );


    const data =
        await response.json();


    if (!response.ok) {
        throw new Error(
            data.message ||
            "Unable to update product"
        );
    }

    clearProductsCache();
    return normalizeProduct(
        data.product
    );
}


/*
 * ---------------------------------------------------------
 * DELETE PRODUCT
 * ---------------------------------------------------------
 */
export async function deleteProduct(
    id
) {
    const response =
        await fetch(
            `${API_BASE}/${encodeURIComponent(id)}`,
            {
                method:
                    "DELETE"
            }
        );


    const data =
        await response.json();


    if (!response.ok) {
        throw new Error(
            data.message ||
            "Unable to delete product"
        );
    }

    clearProductsCache();
    return data;
}



/*
 * Keep the existing local catalog export
 * for components that still use it.
 */
export {
    initialProducts
};