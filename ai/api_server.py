from fastapi import FastAPI
from pydantic import BaseModel
import time
from typing import List

from real_ai_engine import RealCookieAI

app = FastAPI(title="Phoxsee AI Engine")
ai = RealCookieAI()

class ScanRequest(BaseModel):
    url: str
    cookies: List[str]

@app.get('/health')
async def health():
    return {
        'status': 'healthy',
        'runtime': ai.runtime_info()
    }

@app.post('/analyze')
async def analyze_cookies(request: ScanRequest):
    results = []
    for cookie in request.cookies:
        start = time.time()
        analysis = ai.analyze_cookie(cookie)
        processing_time = time.time() - start
        results.append({
            'cookie': cookie,
            'analysis': analysis,
            'processing_time': processing_time
        })

    # simple aggregate summary
    summary_text = '\n'.join([f"{r['cookie']}: {r['analysis']['predicted_company']} ({r['analysis']['confidence']:.2f})" for r in results])

    return {
        'url': request.url,
        'total_cookies': len(request.cookies),
        'ai_analyses': results,
        'summary': summary_text
    }

if __name__ == '__main__':
    import uvicorn
    uvicorn.run(app, host='0.0.0.0', port=8000)
