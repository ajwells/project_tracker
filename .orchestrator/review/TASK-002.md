---
id: TASK-002
branch: item/TASK-002-keep-dist-project-tracker-html
base: master
made: 2026-12-06 14:44
---

## Commits
1019810 TASK-002: test that dist/ matches a fresh build; rebuild dist/

## Stat
 .gitattributes            |  3 +++
 dist/project-tracker.html |  2 +-
 test/static-build.test.js | 28 ++++++++++++++++++++++++++++
 3 files changed, 32 insertions(+), 1 deletion(-)

## Diff
```diff
diff --git a/.gitattributes b/.gitattributes
new file mode 100644
index 0000000..e14eab3
--- /dev/null
+++ b/.gitattributes
@@ -0,0 +1,3 @@
+# The static build (scripts/build-static.js) matches exact text in public/index.html,
+# so public/ is checked out with LF line endings whatever core.autocrlf says.
+public/** text=auto eol=lf
diff --git a/dist/project-tracker.html b/dist/project-tracker.html
index 321954d..8d6303a 100644
--- a/dist/project-tracker.html
+++ b/dist/project-tracker.html
@@ -443,7 +443,7 @@ window.PROJECT_TRACKER_STATIC = true;
   const pptx = document.createElement('script');
```

The diff is cut at 400 KB. The full one: `git diff master...item/TASK-002-keep-dist-project-tracker-html`
