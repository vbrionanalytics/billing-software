"""#1764: a receipt or payment cannot be dated after today in India."""

from datetime import datetime, timezone

import pytest

from src.api.routes import payments as payments_route
from src.services import gst_tax_service

RECEIPT_REFUSAL = (
    "The receipt date can’t be after today. "
    "For a post-dated cheque, record it on the cheque’s date."
)
PAYMENT_REFUSAL = "The payment date can’t be after today."
REFUSAL = {"receipt": RECEIPT_REFUSAL, "payment": PAYMENT_REFUSAL}

# 15:30 in India on 14 December 2026.
NOON_UTC = datetime(2026, 12, 14, 10, 0, tzinfo=timezone.utc)


def _freeze(monkeypatch, instant):
    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return instant.astimezone(tz) if tz else instant.replace(tzinfo=None)

    monkeypatch.setattr(gst_tax_service, "datetime", Clock)


@pytest.fixture
def shop(client, monkeypatch):
    from quotation_helpers import GST_MH, create_ledger, ok

    ok(client.put("/api/company/", json={
        "name": "Acme Traders", "address": "1 Market Road", "gst": GST_MH, "phone_number": "9876543210",
        "currency_code": "INR", "email": "hello@acme.example", "website": "", "bank_name": "",
        "branch_name": "", "account_name": "", "account_number": "", "ifsc_code": "",
    }))
    fy = ok(client.post("/api/financial-years/", json={
        "label": "2026-27", "start_date": "2026-04-01", "end_date": "2027-03-31",
    }), 201)
    ok(client.put(f"/api/financial-years/{fy['id']}/activate"))
    _freeze(monkeypatch, NOON_UTC)
    return client, create_ledger(client)["id"]


def _body(ledger_id, voucher_type, date=None, **extra):
    body = {"ledger_id": ledger_id, "voucher_type": voucher_type, "amount": 100, "mode": "bank", **extra}
    if date is not None:
        body["date"] = date
    return body


@pytest.fixture
def numbers(monkeypatch):
    """The series numbers handed out, in order."""
    given = []
    real = payments_route.generate_next_number

    def spy(*args, **kwargs):
        number = real(*args, **kwargs)
        given.append(number)
        return number

    monkeypatch.setattr(payments_route, "generate_next_number", spy)
    return given


@pytest.mark.parametrize("voucher_type", ["receipt", "payment"])
def test_create_dated_tomorrow_is_refused_and_uses_no_number(shop, numbers, voucher_type):
    client, ledger_id = shop
    response = client.post("/api/payments/", json=_body(ledger_id, voucher_type, "2026-12-15T10:00:00"))

    assert response.status_code == 400, response.text
    assert response.json()["detail"] == REFUSAL[voucher_type]
    assert numbers == []
    assert client.get("/api/payments/").json() == []

    # The next real one gets the first number: the refusal did not use one.
    saved = client.post("/api/payments/", json=_body(ledger_id, voucher_type, "2026-12-14T10:00:00"))
    assert saved.status_code == 200, saved.text
    assert numbers == [saved.json()["payment_number"]]
    assert saved.json()["payment_number"].endswith("1")


@pytest.mark.parametrize("voucher_type", ["receipt", "payment"])
@pytest.mark.parametrize("when", ["2026-12-14T00:00:00", "2026-12-14T23:59:00", "2026-12-01T09:00:00", None])
def test_create_dated_today_earlier_or_missing_is_saved(shop, voucher_type, when):
    client, ledger_id = shop
    response = client.post("/api/payments/", json=_body(ledger_id, voucher_type, when))

    assert response.status_code == 200, response.text
    assert response.json()["date"].startswith(when[:10] if when else "2026-12-14")


def test_the_day_follows_india_around_midnight_utc(shop, monkeypatch):
    client, ledger_id = shop
    # 19:00 UTC on the 14th is 00:30 on the 15th in India, so the 15th is today.
    _freeze(monkeypatch, datetime(2026, 12, 14, 19, 0, tzinfo=timezone.utc))
    allowed = client.post("/api/payments/", json=_body(ledger_id, "receipt", "2026-12-15T09:00:00"))
    assert allowed.status_code == 200, allowed.text
    refused = client.post("/api/payments/", json=_body(ledger_id, "receipt", "2026-12-16T00:00:00"))
    assert refused.status_code == 400
    assert refused.json()["detail"] == RECEIPT_REFUSAL

    # 18:29 UTC is 23:59 in India: still the 14th, so the 15th is tomorrow.
    _freeze(monkeypatch, datetime(2026, 12, 14, 18, 29, tzinfo=timezone.utc))
    refused = client.post("/api/payments/", json=_body(ledger_id, "receipt", "2026-12-15T00:00:00"))
    assert refused.status_code == 400
    assert refused.json()["detail"] == RECEIPT_REFUSAL


def test_an_offset_date_is_judged_by_its_india_day(shop):
    client, ledger_id = shop
    # 20:00 UTC on the 14th is 01:30 on the 15th in India: tomorrow.
    refused = client.post("/api/payments/", json=_body(ledger_id, "receipt", "2026-12-14T20:00:00Z"))
    assert refused.status_code == 400


@pytest.mark.parametrize("voucher_type", ["receipt", "payment"])
def test_update_to_tomorrow_is_refused_and_nothing_changes(shop, voucher_type):
    client, ledger_id = shop
    created = client.post("/api/payments/", json=_body(ledger_id, voucher_type, "2026-12-10T10:00:00")).json()

    response = client.put(
        f"/api/payments/{created['id']}",
        json=_body(ledger_id, voucher_type, "2026-12-15T10:00:00", amount=555),
    )

    assert response.status_code == 400, response.text
    assert response.json()["detail"] == REFUSAL[voucher_type]
    again = client.get(f"/api/payments/{created['id']}").json()
    assert again["date"].startswith("2026-12-10")
    assert float(again["amount"]) == 100


@pytest.mark.parametrize("voucher_type", ["receipt", "payment"])
def test_update_to_today_or_earlier_is_saved(shop, voucher_type):
    client, ledger_id = shop
    created = client.post("/api/payments/", json=_body(ledger_id, voucher_type, "2026-12-10T10:00:00")).json()

    for when in ("2026-12-14T22:00:00", "2026-12-02T10:00:00"):
        response = client.put(f"/api/payments/{created['id']}", json=_body(ledger_id, voucher_type, when))
        assert response.status_code == 200, response.text
        assert response.json()["date"].startswith(when[:16])


def test_a_receipt_saved_with_a_future_date_can_still_have_its_amount_and_note_edited(shop, db_session):
    from src.models.payment import Payment

    client, ledger_id = shop
    created = client.post("/api/payments/", json=_body(ledger_id, "receipt", "2026-12-14T10:00:00")).json()
    # As saved before the fix: dated in the future.
    row = db_session.get(Payment, created["id"])
    row.date = datetime(2027, 1, 20, 11, 0)
    db_session.commit()

    same_date = client.put(
        f"/api/payments/{created['id']}",
        json=_body(ledger_id, "receipt", "2027-01-20T11:00:00", amount=250, notes="Edited"),
    )
    assert same_date.status_code == 200, same_date.text
    assert float(same_date.json()["amount"]) == 250

    # Same day, other time of day: the day is unchanged, so it is allowed.
    other_time = client.put(
        f"/api/payments/{created['id']}",
        json=_body(ledger_id, "receipt", "2027-01-20T16:45:00", amount=260),
    )
    assert other_time.status_code == 200, other_time.text

    no_date = client.put(f"/api/payments/{created['id']}", json=_body(ledger_id, "receipt", amount=270))
    assert no_date.status_code == 200, no_date.text

    # Moving it to another future day is refused.
    moved = client.put(
        f"/api/payments/{created['id']}",
        json=_body(ledger_id, "receipt", "2027-01-21T11:00:00"),
    )
    assert moved.status_code == 400
    assert moved.json()["detail"] == RECEIPT_REFUSAL


def test_an_opening_balance_is_not_checked(shop):
    client, ledger_id = shop
    response = client.post("/api/payments/", json=_body(ledger_id, "opening_balance", "2027-02-01T00:00:00"))
    assert response.status_code == 200, response.text
