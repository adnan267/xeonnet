"""One-time export of the data worth keeping when the website moves from Django to Cloudflare.

Run it ONCE on your own PC against the live database, then send the JSON file it writes:

    cd backend
    pip install -r requirements.txt
    set DATABASE_URL=postgresql://...      (Windows)   or   export DATABASE_URL=postgresql://...   (Mac/Linux)
    python manage.py export_keep keep.json

It only READS the database. It never prints or stores the database password, and it does not
export password hashes: staff passwords are set again on the new site.
"""
import json
from datetime import date, datetime
from decimal import Decimal

from django.apps import apps
from django.core.management.base import BaseCommand
from django.db import models

from accounts.models import User
from office.models import Client, CompanySettings, Credential, Document, DocumentItem, Payment


def plain(value):
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return str(value)
    return value


def row(obj, skip=()):
    """Own fields of a model instance as a plain dict (foreign keys become <name>_id)."""
    out = {}
    for f in obj._meta.concrete_fields:
        if f.name in skip:
            continue
        out[f.attname] = plain(getattr(obj, f.attname))
    return out


class Command(BaseCommand):
    help = "Write certificates, invoices/proposals, clients, company settings and staff users to one JSON file."

    def add_arguments(self, parser):
        parser.add_argument("path", nargs="?", default="keep.json")

    def handle(self, *args, **opts):
        staff = User.objects.exclude(role__in=["client", "remote", "student"]).order_by("id")
        docs = Document.objects.order_by("id")
        client_ids = set(docs.values_list("client_id", flat=True))
        clients = Client.objects.filter(pk__in=client_ids).order_by("id")

        data = {
            "exported_at": datetime.utcnow().isoformat() + "Z",
            "company_settings": row(CompanySettings.get(), skip=("id",)),
            "staff_users": [row(u, skip=("password", "is_superuser", "last_login", "groups", "user_permissions")) for u in staff],
            "clients": [row(c, skip=("user",)) for c in clients],
            "documents": [row(d, skip=("created_by", "project")) for d in docs],
            "document_items": [row(i) for i in DocumentItem.objects.order_by("document_id", "position", "id")],
            "payments": [row(p, skip=("recorded_by",)) for p in Payment.objects.order_by("id")],
            "credentials": [row(c) for c in Credential.objects.order_by("id")],
        }
        with open(opts["path"], "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False, indent=2)

        self.stdout.write(self.style.SUCCESS(f"Wrote {opts['path']}"))
        for key in ("staff_users", "clients", "documents", "document_items", "payments", "credentials"):
            self.stdout.write(f"  {key}: {len(data[key])}")
        invoices = sum(1 for d in data["documents"] if d["doc_type"] == "invoice")
        self.stdout.write(f"  (documents: {invoices} invoice, {len(data['documents']) - invoices} proposal)")

        # What is NOT exported, so nothing is dropped by surprise
        self.stdout.write("Left behind (not exported):")
        for label in ("learn.Course", "learn.Enrollment", "remote.Worker", "office.Project", "office.Review",
                      "office.Subscriber", "office.Message", "accounts.User"):
            try:
                self.stdout.write(f"  {label}: {apps.get_model(label).objects.count()}")
            except LookupError:
                pass
