from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Attempt, Course, Enrollment, Question

User = get_user_model()


def staff(role):
    u = User.objects.create_user(email=f"{role}@x.test", password="pass12345!", role=role)
    c = APIClient()
    c.force_authenticate(u)
    return u, c


def answer_all(paper, right=True):
    """Pick the right (or wrong) option using the real questions, mapped through the shuffled order."""
    a = Attempt.objects.get(pk=paper["attempt"])
    out = {}
    for q in paper["questions"]:
        real = Question.objects.get(pk=q["id"])
        perm = a.order[str(q["id"])]
        want = real.correct if right else (real.correct + 1) % len(real.options)
        out[str(q["id"])] = perm.index(want)
    return out


class Learning(TestCase):
    def setUp(self):
        self.c = Course.objects.get(slug="social-media-marketing")
        self.c.is_published, self.c.certificate_fee = True, Decimal("1500")
        self.c.save()
        self.hr, self.hr_api = staff("hr")
        self.acc, self.acc_api = staff("accounts")

    def join(self, email="sana@x.test"):
        s = APIClient()
        r = s.post(f"/api/public/courses/{self.c.slug}/enroll", {"name": "Sana Malik", "email": email, "phone": "0300 1112223",
                                                                 "password": "Strong-pass-77"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        return s, r.json()["enrollment"]

    def pass_test(self, s, eid):
        for lid in self.c.lessons.values_list("id", flat=True):
            s.post(f"/api/learn/courses/{eid}/lessons/{lid}", {"done": True}, format="json")
        paper = s.post(f"/api/learn/courses/{eid}/test", {}, format="json").json()
        return s.post(f"/api/learn/attempts/{paper['attempt']}", {"answers": answer_all(paper)}, format="json").json()

    def test_public_listing_hides_drafts_and_answers(self):
        Course.objects.create(title="Draft", is_published=False)
        rows = APIClient().get("/api/public/courses").json()
        titles = [x["title"] for x in rows]
        self.assertNotIn("Draft", titles)
        self.assertEqual(len(titles), 8)
        self.assertIn("certificate_fee", rows[0])
        self.assertNotIn("price", rows[0])
        d = APIClient().get(f"/api/public/courses/{self.c.slug}").json()
        self.assertEqual(len(d["syllabus"]), 6)
        self.assertEqual(len(d["previews"]), 1)
        self.assertNotIn("correct", str(d))

    def test_free_course_paid_certificate_full_flow(self):
        s, eid = self.join()
        self.assertEqual(s.get("/api/auth/me").json()["is_student"], True)
        course = s.get(f"/api/learn/courses/{eid}").json()
        self.assertEqual((course["enrollment"]["status"], len(course["lessons"])), ("active", 6))     # free: all lessons open
        lesson_ids = list(self.c.lessons.values_list("id", flat=True))
        # no fee before passing
        self.assertEqual(s.post(f"/api/learn/courses/{eid}/pay", {"method": "jazzcash", "reference": "JC1"}, format="json").status_code, 400)
        # test locked until lessons are done
        self.assertEqual(s.post(f"/api/learn/courses/{eid}/test", {}, format="json").status_code, 400)
        for lid in lesson_ids:
            s.post(f"/api/learn/courses/{eid}/lessons/{lid}", {"done": True}, format="json")
        paper = s.post(f"/api/learn/courses/{eid}/test", {}, format="json").json()
        self.assertEqual(len(paper["questions"]), 10)
        self.assertNotIn("correct", str(paper))
        self.assertEqual(s.post(f"/api/learn/courses/{eid}/test", {}, format="json").json()["attempt"], paper["attempt"])  # same open test
        # fail 3 times -> locked; staff gives one more; pass -> certificate fee due
        for i in range(3):
            r = s.post(f"/api/learn/attempts/{paper['attempt']}", {"answers": answer_all(paper, right=False)}, format="json").json()
            self.assertFalse(r["passed"])
            self.assertEqual(r["score"], 0)
            if i < 2:
                paper = s.post(f"/api/learn/courses/{eid}/test", {}, format="json").json()
        self.assertEqual(s.post(f"/api/learn/courses/{eid}/test", {}, format="json").status_code, 400)
        self.hr_api.patch(f"/api/staff/learn/enrollments/{eid}", {"extra_attempts": 1}, format="json")
        paper = s.post(f"/api/learn/courses/{eid}/test", {}, format="json").json()
        r = s.post(f"/api/learn/attempts/{paper['attempt']}", {"answers": answer_all(paper)}, format="json").json()
        self.assertTrue(r["passed"])
        self.assertEqual((r["score"], r["status"], r["fee"], r["certificate"]), (100, "passed", "1500.00", None))
        self.assertEqual(s.post(f"/api/learn/attempts/{paper['attempt']}", {"answers": {}}, format="json").status_code, 400)
        self.assertEqual(s.post(f"/api/learn/courses/{eid}/test", {}, format="json").status_code, 400)            # no more tests
        self.c.certificate_fee = Decimal("9999")                                                             # fee fixed at passing
        self.c.save()
        # pay the certificate fee: reject once, then approve
        self.assertEqual(s.post(f"/api/learn/courses/{eid}/pay", {"method": "jazzcash"}, format="json").status_code, 400)
        p = s.post(f"/api/learn/courses/{eid}/pay", {"method": "jazzcash", "reference": "JC123", "payer_name": "Sana"}, format="json")
        self.assertEqual(p.status_code, 201, p.content)
        self.assertEqual((p.json()["amount"], p.json()["kind"]), ("1500.00", "certificate"))
        self.assertEqual(s.post(f"/api/learn/courses/{eid}/pay", {"method": "jazzcash", "reference": "x"}, format="json").status_code, 400)
        self.assertEqual(Enrollment.objects.get(pk=eid).status, "review")
        self.assertEqual(self.hr_api.post(f"/api/staff/learn/payments/{p.json()['id']}/approve", {}, format="json").status_code, 403)
        self.acc_api.post(f"/api/staff/learn/payments/{p.json()['id']}/reject", {"note": "Wrong amount"}, format="json")
        self.assertEqual(Enrollment.objects.get(pk=eid).status, "passed")
        self.assertEqual(s.get("/api/learn/certificates").json(), [])
        p2 = s.post(f"/api/learn/courses/{eid}/pay", {"method": "bank", "reference": "BANK9"}, format="json").json()
        self.acc_api.post(f"/api/staff/learn/payments/{p2['id']}/approve", {}, format="json")
        course = s.get(f"/api/learn/courses/{eid}").json()
        self.assertEqual((course["enrollment"]["status"], len(course["lessons"])), ("completed", 6))   # lessons stay open
        code = course["certificate"]["code"]
        self.assertTrue(code.startswith("XN-CRS-"))
        v = APIClient().get(f"/api/public/verify/{code}").json()
        self.assertEqual((v["holder_name"], v["doc_type"], v["title"]), ("Sana Malik", "Course Certificate", self.c.title))
        self.assertEqual(s.get("/api/learn/certificates").json()[0]["code"], code)
        self.assertEqual(s.post(f"/api/learn/courses/{eid}/pay", {"method": "bank", "reference": "again"}, format="json").status_code, 400)
        self.assertEqual(Decimal(self.acc_api.get("/api/staff/learn/overview").json()["fees_received"]), Decimal("1500"))

    def test_free_certificate_is_issued_on_passing(self):
        self.c.certificate_fee = Decimal("0")
        self.c.save()
        s, eid = self.join()
        r = self.pass_test(s, eid)
        self.assertTrue(r["passed"])
        self.assertEqual(r["status"], "completed")
        self.assertTrue(r["certificate"].startswith("XN-CRS-"))

    def test_cash_at_office_issues_certificate(self):
        s, eid = self.join()
        self.assertEqual(self.acc_api.post(f"/api/staff/learn/enrollments/{eid}/cash", {}, format="json").status_code, 400)  # not passed yet
        self.pass_test(s, eid)
        self.assertEqual(self.hr_api.post(f"/api/staff/learn/enrollments/{eid}/cash", {}, format="json").status_code, 403)  # HR: no fees
        r = self.acc_api.post(f"/api/staff/learn/enrollments/{eid}/cash", {"note": "Paid at office"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["status"], "completed")
        self.assertTrue(r.json()["certificate"].startswith("XN-CRS-"))

    def test_roles_are_separate(self):
        s, eid = self.join()
        self.assertEqual(Enrollment.objects.get(pk=eid).status, "active")
        for path in ["/api/staff/dashboard", "/api/remote/home", "/api/portal/summary", "/api/staff/learn/courses"]:
            self.assertIn(s.get(path).status_code, (401, 403), path)
        other, _ = self.join("x2@x.test")
        self.assertEqual(other.get(f"/api/learn/courses/{eid}").status_code, 404)        # not their enrolment
        self.assertEqual(self.hr_api.get("/api/learn/home").status_code, 403)

    def test_staff_builds_course(self):
        c = self.hr_api.post("/api/staff/learn/courses", {"title": "Python for Beginners", "certificate_fee": "2000", "duration": "6 Weeks"}, format="json").json()
        self.assertEqual((c["slug"], c["certificate_fee"]), ("python-for-beginners", "2000.00"))
        self.assertEqual(self.hr_api.post("/api/staff/learn/questions", {"course": c["id"], "text": "Q", "options": ["A"], "correct": 0}, format="json").status_code, 400)
        self.assertEqual(self.hr_api.post("/api/staff/learn/questions", {"course": c["id"], "text": "Q", "options": ["A", "B"], "correct": 1}, format="json").status_code, 201)
        self.assertEqual(self.hr_api.post("/api/staff/learn/lessons", {"course": c["id"], "title": "Intro", "video_url": "https://youtu.be/abc"}, format="json").status_code, 201)
        self.assertEqual(self.acc_api.post("/api/staff/learn/courses", {"title": "No"}, format="json").status_code, 403)


class Catalogue(TestCase):
    def test_every_course_is_complete_and_answers_valid(self):
        for c in Course.objects.filter(is_published=True):
            self.assertGreaterEqual(c.lessons.count(), 5, c.slug)
            self.assertGreaterEqual(c.questions.count(), c.questions_per_test or 1, c.slug)
            for q in c.questions.all():
                self.assertLess(q.correct, len(q.options))
                self.assertEqual(len(set(q.options)), len(q.options), q.text)
        self.assertFalse(Course.objects.filter(slug="social-media-marketing-basics").exists())
