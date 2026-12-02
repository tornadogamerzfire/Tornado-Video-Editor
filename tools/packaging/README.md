# Packaging tools

Create the final ZIP from the project directory:

```bash
# From Tornado-Video-Editor root:
cd /home/user
zip -r Tornado-Video-Editor.zip Tornado-Video-Editor \
  -x '*/node_modules/*' -x '*/build/*' -x '*/.gradle/*' \
  -x '*/.env' -x '*.log' -x '*/dist/*' -x '*/.idea/*'
```

Verify:
- No populated `.env` files
- No `node_modules`, Gradle caches, or dist outputs
- All required source folders present
