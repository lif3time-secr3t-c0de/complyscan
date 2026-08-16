import time

# Try to import heavy ML libraries; if unavailable, provide lightweight fallbacks
HAS_ML = True
try:
    import joblib
    import pandas as pd
    import numpy as np
    from sentence_transformers import SentenceTransformer
    from sklearn.ensemble import RandomForestClassifier
except Exception:
    HAS_ML = False

# Optional: ollama client (requires ollama-python)
try:
    import ollama
except Exception:
    ollama = None


class DummyEmbedder:
    def encode(self, items):
        # simple deterministic numeric features from string hashes
        out = []
        for s in items:
            h = abs(hash(s)) % 1000
            out.append([float((h % 100) / 100.0)])
        return out


class DummyClassifier:
    def __init__(self):
        # tiny mapping
        self.map = {
            '_ga': 'Google',
            '_gid': 'Google',
            '_fbp': 'Meta'
        }

    def predict(self, X):
        # This classifier receives numeric embeddings in fallback mode,
        # so prediction-by-string is not reliable. Kept for compatibility,
        # but fallback inference is handled directly in analyze_cookie.
        return ['unknown' for _ in X]

    def predict_proba(self, X):
        # return conservative fallback probabilities
        return [[0.8, 0.2] for _ in X]


class RealCookieAI:
    def __init__(self, classifier_path='cookie_classifier.pkl', dataset_path='cookie_dataset.csv'):
        self.classifier_path = classifier_path
        self.dataset_path = dataset_path
        if HAS_ML:
            self.embedder = SentenceTransformer('all-MiniLM-L6-v2')
        else:
            self.embedder = DummyEmbedder()

        self.classifier = self.load_or_train_classifier()
        self.ollama_client = (ollama.Client() if ollama and hasattr(ollama, 'Client') else None)

        # Lightweight fallback heuristics when ML stack is unavailable
        self.fallback_map = {
            '_ga': 'Google',
            '_gid': 'Google',
            '_gat': 'Google',
            '_gcl': 'Google',
            '_fbp': 'Meta',
            '_fbc': 'Meta',
            '_hj': 'Hotjar',
            '_cl': 'Microsoft',
            '_tt': 'TikTok',
            '_pin': 'Pinterest',
        }

    def runtime_info(self):
        mode = 'fallback'
        if HAS_ML:
            mode = 'ml'
        if self.ollama_client:
            mode = 'ml+llm'
        return {
            'mode': mode,
            'has_ml_stack': HAS_ML,
            'has_ollama': bool(self.ollama_client),
        }

    def load_or_train_classifier(self):
        if HAS_ML:
            try:
                clf = joblib.load(self.classifier_path)
                return clf
            except Exception:
                return self.train_new_model()
        else:
            return DummyClassifier()

    def train_new_model(self):
        try:
            cookies_df = pd.read_csv(self.dataset_path)
        except Exception:
            # Minimal fallback: tiny dataset
            cookies_df = None

        if HAS_ML and cookies_df is not None:
            X = self.embedder.encode(cookies_df['cookie_name'].tolist())
            y = cookies_df['company'].values

            clf = RandomForestClassifier(n_estimators=100)
            clf.fit(X, y)
            joblib.dump(clf, self.classifier_path)
            return clf
        else:
            return DummyClassifier()

    def analyze_cookie(self, cookie_name: str):
        if HAS_ML:
            embedding = self.embedder.encode([cookie_name])
            try:
                prediction = self.classifier.predict(embedding)[0]
                proba = float(self.classifier.predict_proba(embedding)[0][-1])
            except Exception:
                prediction = 'unknown'
                proba = 0.0
        else:
            lower_name = cookie_name.lower()
            prediction = 'unknown'
            proba = 0.2
            for prefix, company in self.fallback_map.items():
                if lower_name.startswith(prefix):
                    prediction = company
                    proba = 0.85
                    break

        explanation = ''
        if self.ollama_client:
            try:
                resp = self.ollama_client.chat(model='llama3', messages=[{'role': 'user', 'content': f"Explain what cookie '{cookie_name}' might be used for"}])
                explanation = resp.get('message', {}).get('content', '')
            except Exception:
                explanation = ''

        return {
            'predicted_company': prediction,
            'confidence': proba,
            'explanation': explanation,
            'model': 'RandomForest + local-llm' if self.ollama_client else ('Dummy' if not HAS_ML else 'RandomForest'),
            'is_ai': True
        }


if __name__ == '__main__':
    # Quick test
    ai = RealCookieAI()
    print(ai.analyze_cookie('_ga'))
