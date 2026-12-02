#!/bin/bash
#
# Start script for Innovation Curious Coffee

PORT=3000

export NODE_PORT=${PORT}
exec node /opt/bin/server.js -- ${PORT}
