import uuid;
from dotenv import load_dotenv;
from fastapi import FastAPI, Header;
from solstrel_content import ContentGuard;
from pydantic import BaseModel;
import requests;

load_dotenv()

guards = {
    name: ContentGuard.from_pretrained(
        name,
        mode='strict',
        category_thresholds={"fraud_cyber": 0.6,"violence": 0.86}
    )
    for name in ("nano", "small", "pro")
}

class Item(BaseModel):
    content: str
    source: str | None=None
    id: str | int | None=None

app = FastAPI()

@app.post('/contentFilter')
async def contentFilter(item: Item, authorization: str=Header("")):
    for guard in guards:
        res = guards[guard].scan(item.content);
        if (res.flagged):
            print(f"Content flagged! Stopped at model", guard, f"\nContent: {item.content}")
            # print("Found in", res.latency_ms, "ms")
            # print("\"", testContent, "\"", "had a score of", res.score, 'in categories', res.flagged_categories)
            # print("Advanced:", res.category_scores)
            print("-----------------------------------")

            try:
                reports_res = requests.post("https://storage.clovercode.org/api/v2/reports", json={
                    "targetType": item.source if item.source else None,
                    "targetId": item.id if item.id else None,
                    "reason": res.flagged_categories[0] if res.flagged_categories else None,
                    "notes": f"[AUTO-MODERATION]: Blocked comment. Content: {item.content}"
                }, headers={
                    "Authorization" : authorization,
                    "Idempotency-Key" : str(uuid.uuid4())
                }, timeout=10)

                # print(reports_res.status_code, reports_res.text)
                reports_res.raise_for_status();
            except requests.exceptions.RequestException as e:
                print("Failed to send auto-moderation report:", e)

            return { "flagged": True };
        # print(res.flagged, "score", res.score)
    return { "flagged": False };
