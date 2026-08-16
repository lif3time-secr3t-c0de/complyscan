import json
import ollama

class PhoxseeSpecializedAI:
    def __init__(self, model_name='phoxsee-ai'):
        self.model = model_name

    def analyze_compliance(self, website_data: dict):
        prompt = f"""
        Analyze this website compliance data:

        URL: {website_data.get('url')}
        Cookies found: {website_data.get('cookies')}
        Business type: {website_data.get('business_type','unknown')}

        Provide analysis in JSON format.
        """
        try:
            response = ollama.chat(model=self.model, messages=[{'role':'user','content':prompt}], format='json')
            return json.loads(response['message']['content'])
        except Exception as e:
            return {'error': str(e)}
