# Secret-detection check

Before committing or zipping, scan the tree for accidentally committed secrets:

```
# Example (run from Tornado-Video-Editor root):
grep -RInE "sk-|AIza|service.role|service_role|\.env\b" --include="*.ts" --include="*.kt" --include="*.java" --include="*.json" --include="*.gradle" . \
  | grep -v node_modules | grep -v build | grep -v ".env.example"
```

Expected result: no matches outside `.env.example` templates and lockfiles. Populated `.env` files are gitignored.