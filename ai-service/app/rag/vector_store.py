import os
import chromadb
from typing import List, Dict, Any, Optional
from app.config.settings import settings

class VectorStore:
    def __init__(self):
        os.makedirs(settings.CHROMA_PERSIST_DIRECTORY, exist_ok=True)
        self.client = chromadb.PersistentClient(path=settings.CHROMA_PERSIST_DIRECTORY)
        self.products_collection = self.client.get_or_create_collection(
            name=settings.VECTOR_COLLECTION_PRODUCTS,
            metadata={"description": "EdKart Public Active Products"}
        )
        self.sellers_collection = self.client.get_or_create_collection(
            name=settings.VECTOR_COLLECTION_SELLERS,
            metadata={"description": "EdKart Tenant-Isolated Seller Documents"}
        )

    def index_products(self, products: List[Dict[str, Any]], embeddings: List[List[float]]):
        """
        Indexes active products into the public_products collection.
        Outdated or inactive products are safely managed.
        """
        ids = []
        documents = []
        metadatas = []
        valid_embeddings = []

        for p, emb in zip(products, embeddings):
            pid = str(p["id"])
            doc = f"Product: {p.get('name')}. Category: {p.get('category')}. Price: ₹{p.get('price')}. Seller: {p.get('seller')}. Stock: {p.get('stock')}. Details: {p.get('description')}"
            
            meta = {
                "productId": int(p["id"]),
                "name": str(p.get("name", "")),
                "category": str(p.get("category", "")),
                "description": str(p.get("description", "")),
                "price": float(p.get("price", 0.0)),
                "stock": int(p.get("stock", 0)),
                "status": str(p.get("status", "ACTIVE")),
                "seller": str(p.get("seller", "")),
                "sellerId": int(p["sellerId"]) if p.get("sellerId") is not None else 0,
                "visibility": "PUBLIC"
            }

            ids.append(pid)
            documents.append(doc)
            metadatas.append(meta)
            valid_embeddings.append(emb)

        if ids:
            self.products_collection.upsert(
                ids=ids,
                documents=documents,
                metadatas=metadatas,
                embeddings=valid_embeddings
            )

    def search_products(
        self,
        query_embedding: List[float],
        limit: int = 5,
        category: Optional[str] = None,
        max_price: Optional[float] = None
    ) -> List[Dict[str, Any]]:
        """
        Performs semantic similarity search over public products with metadata filtering.
        """
        where_clauses = [
            {"visibility": "PUBLIC"},
            {"status": "ACTIVE"},
            {"stock": {"$gt": 0}},
        ]
        if category and category.lower() != "all":
            where_clauses.append({"category": category})
        if max_price is not None:
            where_clauses.append({"price": {"$lte": float(max_price)}})

        where = {"$and": where_clauses} if len(where_clauses) > 1 else where_clauses[0]

        results = self.products_collection.query(
            query_embeddings=[query_embedding],
            n_results=limit,
            where=where
        )

        matched = []
        if results and results.get("ids") and len(results["ids"]) > 0:
            ids = results["ids"][0]
            metadatas = results["metadatas"][0] if results.get("metadatas") else []
            distances = results["distances"][0] if results.get("distances") else []
            for i in range(len(ids)):
                meta = metadatas[i] if i < len(metadatas) else {}
                dist = distances[i] if i < len(distances) else 1.0
                matched.append({
                    "id": meta.get("productId"),
                    "name": meta.get("name"),
                    "category": meta.get("category"),
                    "description": meta.get("description"),
                    "price": meta.get("price"),
                    "stock": meta.get("stock"),
                    "seller": meta.get("seller"),
                    "sellerId": meta.get("sellerId"),
                    "status": meta.get("status"),
                    "similarityScore": round(1.0 - dist, 3)
                })

        return matched

    def index_seller_doc(self, seller_id: int, doc_id: str, title: str, content: str, embedding: List[float]):
        """
        Indexes private seller knowledge with tenant isolation.
        """
        full_id = f"seller_{seller_id}_{doc_id}"
        self.sellers_collection.upsert(
            ids=[full_id],
            documents=[content],
            metadatas=[{
                "sellerId": int(seller_id),
                "title": title,
                "visibility": "SELLER_PRIVATE"
            }],
            embeddings=[embedding]
        )

    def search_seller_docs(self, seller_id: int, query_embedding: List[float], limit: int = 3) -> List[Dict[str, Any]]:
        """
        Retrieves seller documents strictly matching the authenticated sellerId.
        Cross-seller leakage is prevented at the query filter level.
        """
        results = self.sellers_collection.query(
            query_embeddings=[query_embedding],
            n_results=limit,
            where={"sellerId": int(seller_id)}
        )

        matched = []
        if results and results.get("documents") and len(results["documents"]) > 0:
            docs = results["documents"][0]
            metadatas = results["metadatas"][0] if results.get("metadatas") else []
            for doc, meta in zip(docs, metadatas):
                matched.append({
                    "title": meta.get("title"),
                    "content": doc,
                    "sellerId": meta.get("sellerId")
                })
        return matched

vector_store = VectorStore()
