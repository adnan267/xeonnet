"""Courses become free to enroll, study and test; only the certificate has a fee.

- Course.price -> Course.certificate_fee (the old course fee is kept as the starting certificate fee;
  staff can change it per course).
- Students who were waiting to pay a course fee get their course opened.
- Payments made before this change are marked as old course-fee payments.
"""
from decimal import Decimal

from django.db import migrations, models


def forwards(apps, schema_editor):
    Enrollment = apps.get_model("learn", "Enrollment")
    FeePayment = apps.get_model("learn", "FeePayment")
    FeePayment.objects.update(kind="course")
    for e in Enrollment.objects.filter(status__in=["unpaid", "review"]):
        e.status = "active"
        e.activated_at = e.activated_at or e.created_at
        e.save(update_fields=["status", "activated_at"])
    for e in Enrollment.objects.filter(status="completed", passed_at__isnull=True):
        e.passed_at = e.completed_at
        e.save(update_fields=["passed_at"])


class Migration(migrations.Migration):
    dependencies = [("learn", "0003_course_catalogue")]

    operations = [
        migrations.RenameField("course", "price", "certificate_fee"),
        migrations.AlterField(
            "course", "certificate_fee",
            models.DecimalField(decimal_places=2, default=Decimal("0"), max_digits=10,
                                help_text="PKR, paid after passing the test; 0 = free certificate")),
        migrations.AddField("enrollment", "passed_at", models.DateTimeField(blank=True, null=True)),
        migrations.AlterField(
            "enrollment", "status",
            models.CharField(choices=[("active", "Studying"), ("passed", "Passed, certificate fee due"),
                                      ("review", "Certificate fee being checked"), ("completed", "Certified"),
                                      ("cancelled", "Cancelled")], default="active", max_length=10)),
        migrations.AlterField(
            "enrollment", "fee",
            models.DecimalField(decimal_places=2, default=Decimal("0"), help_text="Certificate fee (PKR) when the student passed",
                                max_digits=10)),
        migrations.AddField(
            "feepayment", "kind",
            models.CharField(choices=[("certificate", "Certificate fee"), ("course", "Course fee (old)")], default="certificate",
                             max_length=12)),
        migrations.RunPython(forwards, migrations.RunPython.noop),
    ]
