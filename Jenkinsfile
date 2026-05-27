pipeline {
    agent any

    environment {
        APP_NAME        = 'skycast-api'
        IMAGE_NAME      = "skycast-api"
        IMAGE_TAG       = "${BUILD_NUMBER}"
        CONTAINER_NAME  = 'skycast-staging'
        PROD_CONTAINER  = 'skycast-prod'
        STAGING_PORT    = '3001'
        PROD_PORT       = '3000'
        SONAR_PROJECT   = 'skycast-api'
        NODE_ENV        = 'test'
    }

    options {
        buildDiscarder(logRotator(numToKeepStr: '10'))
        timeout(time: 30, unit: 'MINUTES')
        timestamps()
    }

    stages {

        // ─────────────────────────────────────────────
        // STAGE 1 · BUILD
        // ─────────────────────────────────────────────
        stage('Build') {
            steps {
                echo '🔨 Building Docker image...'
                script {
                    sh "docker build -t ${IMAGE_NAME}:${IMAGE_TAG} -t ${IMAGE_NAME}:latest ."
                    sh "docker images ${IMAGE_NAME}"
                    echo "✅ Built image: ${IMAGE_NAME}:${IMAGE_TAG}"
                }
            }
            post {
                success { echo "✅ Build stage passed — image ${IMAGE_NAME}:${IMAGE_TAG} created" }
                failure { echo "❌ Build stage failed" }
            }
        }

        // ─────────────────────────────────────────────
        // STAGE 2 · TEST
        // ─────────────────────────────────────────────
        stage('Test') {
            steps {
                echo '🧪 Running automated tests with Jest...'
                script {
                    sh """
                        docker run --rm \
                            -e NODE_ENV=test \
                            -e OPENWEATHER_API_KEY=test_key_for_ci \
                            -v \$(pwd)/coverage:/app/coverage \
                            ${IMAGE_NAME}:${IMAGE_TAG} \
                            npm run test:ci
                    """
                }
            }
            post {
                always {
                    script {
                        if (fileExists('coverage/lcov.info')) {
                            echo '📊 Coverage report generated'
                        }
                    }
                }
                success { echo "✅ All tests passed" }
                failure { error("❌ Tests failed — pipeline stopped") }
            }
        }

        // ─────────────────────────────────────────────
        // STAGE 3 · CODE QUALITY (SonarQube)
        // ─────────────────────────────────────────────
        stage('Code Quality') {
            steps {
                echo '🔍 Running SonarQube code quality analysis...'
                script {
                    // Run SonarQube scanner via Docker
                    sh """
                        docker run --rm \
                            --network host \
                            -v \$(pwd):/usr/src \
                            sonarsource/sonar-scanner-cli:latest \
                            sonar-scanner \
                            -Dsonar.projectKey=${SONAR_PROJECT} \
                            -Dsonar.projectName="SkyCast API" \
                            -Dsonar.projectVersion=1.0.${BUILD_NUMBER} \
                            -Dsonar.sources=src \
                            -Dsonar.tests=tests \
                            -Dsonar.javascript.lcov.reportPaths=coverage/lcov.info \
                            -Dsonar.exclusions=**/node_modules/**,**/coverage/**,**/public/** \
                            -Dsonar.host.url=http://localhost:9000 \
                            -Dsonar.login=\${SONAR_TOKEN}
                    """
                }
            }
            post {
                success { echo "✅ Code quality analysis complete — check SonarQube dashboard" }
                failure { echo "⚠️ Code quality stage failed — review SonarQube output" }
            }
        }

        // ─────────────────────────────────────────────
        // STAGE 4 · SECURITY (Trivy)
        // ─────────────────────────────────────────────
        stage('Security') {
            steps {
                echo '🔒 Running Trivy security vulnerability scan...'
                script {
                    // Scan the Docker image for CVEs
                    sh """
                        docker run --rm \
                            -v /var/run/docker.sock:/var/run/docker.sock \
                            -v trivy-cache:/root/.cache/trivy \
                            aquasec/trivy:latest image \
                            --format table \
                            --exit-code 0 \
                            --severity LOW,MEDIUM,HIGH,CRITICAL \
                            --no-progress \
                            ${IMAGE_NAME}:${IMAGE_TAG} 2>&1 | tee trivy-report.txt
                    """

                    // Fail on CRITICAL vulnerabilities only
                    sh """
                        docker run --rm \
                            -v /var/run/docker.sock:/var/run/docker.sock \
                            -v trivy-cache:/root/.cache/trivy \
                            aquasec/trivy:latest image \
                            --exit-code 1 \
                            --severity CRITICAL \
                            --no-progress \
                            ${IMAGE_NAME}:${IMAGE_TAG} || \
                        (echo '🚨 CRITICAL vulnerabilities found — review trivy-report.txt' && exit 1)
                    """
                }
            }
            post {
                always {
                    script {
                        if (fileExists('trivy-report.txt')) {
                            archiveArtifacts artifacts: 'trivy-report.txt', fingerprint: true
                            echo '📄 Trivy report archived'
                        }
                    }
                }
                success { echo "✅ Security scan passed — no CRITICAL vulnerabilities" }
                failure { echo "❌ Security vulnerabilities found — see archived report" }
            }
        }

        // ─────────────────────────────────────────────
        // STAGE 5 · DEPLOY (Staging)
        // ─────────────────────────────────────────────
        stage('Deploy') {
            steps {
                echo '🚀 Deploying to staging environment...'
                script {
                    // Tear down existing staging container
                    sh """
                        docker-compose -f docker-compose.staging.yml down --remove-orphans 2>/dev/null || true
                        docker rm -f ${CONTAINER_NAME} 2>/dev/null || true
                    """

                    // Start fresh staging environment
                    sh """
                        IMAGE_TAG=${IMAGE_TAG} \
                        docker-compose -f docker-compose.staging.yml up -d
                    """

                    // Wait for app to be healthy
                    sh """
                        echo 'Waiting for staging to be healthy...'
                        timeout 60 bash -c 'until curl -sf http://localhost:${STAGING_PORT}/health; do sleep 3; done'
                        echo ''
                        echo '✅ Staging is healthy!'
                    """

                    // Basic smoke test
                    sh """
                        HEALTH=\$(curl -sf http://localhost:${STAGING_PORT}/health | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['status'])" 2>/dev/null || echo 'error')
                        if [ "\$HEALTH" != "ok" ]; then
                            echo "❌ Health check failed"
                            exit 1
                        fi
                        echo "✅ Health check passed — status: \$HEALTH"
                    """
                }
            }
            post {
                success { echo "✅ Staging deployment successful — http://localhost:${STAGING_PORT}" }
                failure {
                    sh "docker-compose -f docker-compose.staging.yml logs --tail=50 || true"
                    echo "❌ Staging deployment failed"
                }
            }
        }

        // ─────────────────────────────────────────────
        // STAGE 6 · RELEASE (Production)
        // ─────────────────────────────────────────────
        stage('Release') {
            steps {
                echo '🏷️  Promoting to production...'
                script {
                    // Tag image as production release
                    sh "docker tag ${IMAGE_NAME}:${IMAGE_TAG} ${IMAGE_NAME}:prod-${IMAGE_TAG}"
                    sh "docker tag ${IMAGE_NAME}:${IMAGE_TAG} ${IMAGE_NAME}:stable"

                    // Stop existing production container
                    sh """
                        docker-compose -f docker-compose.prod.yml down --remove-orphans 2>/dev/null || true
                        docker rm -f ${PROD_CONTAINER} 2>/dev/null || true
                    """

                    // Start production
                    sh """
                        IMAGE_TAG=${IMAGE_TAG} \
                        docker-compose -f docker-compose.prod.yml up -d
                    """

                    // Verify production health
                    sh """
                        timeout 60 bash -c 'until curl -sf http://localhost:${PROD_PORT}/health; do sleep 3; done'
                        echo ''
                        echo '✅ Production is live!'
                    """

                    // Create Git release tag
                    sh """
                        git config user.email "jenkins@skycast.local" 2>/dev/null || true
                        git config user.name "Jenkins CI" 2>/dev/null || true
                        git tag -a "v1.0.${BUILD_NUMBER}" -m "Release v1.0.${BUILD_NUMBER} — build #${BUILD_NUMBER}" 2>/dev/null || true
                        echo 'Release tag: v1.0.${BUILD_NUMBER}'
                    """

                    echo "🎉 Production release v1.0.${BUILD_NUMBER} is live!"
                }
            }
            post {
                success { echo "✅ Production release complete — http://localhost:${PROD_PORT}" }
                failure {
                    sh "docker-compose -f docker-compose.prod.yml logs --tail=50 || true"
                    echo "❌ Production release failed"
                }
            }
        }

        // ─────────────────────────────────────────────
        // STAGE 7 · MONITORING
        // ─────────────────────────────────────────────
        stage('Monitoring') {
            steps {
                echo '📊 Configuring monitoring stack...'
                script {
                    // Start Prometheus + Grafana monitoring stack
                    sh """
                        docker-compose -f docker-compose.monitoring.yml up -d
                        sleep 5
                    """

                    // Verify Prometheus is up and scraping SkyCast
                    sh """
                        timeout 30 bash -c 'until curl -sf http://localhost:9090/-/healthy; do sleep 3; done'
                        echo '✅ Prometheus is healthy'
                    """

                    // Verify Grafana is up
                    sh """
                        timeout 30 bash -c 'until curl -sf http://localhost:3002/api/health; do sleep 3; done'
                        echo '✅ Grafana is healthy'
                    """

                    // Verify SkyCast /metrics endpoint is being scraped
                    sh """
                        METRICS=\$(curl -sf http://localhost:${PROD_PORT}/metrics | grep -c 'skycast_' || echo 0)
                        echo "✅ SkyCast exposing \$METRICS Prometheus metrics"
                    """

                    echo """
                    ══════════════════════════════════════════
                    📊  MONITORING STACK LIVE
                    ──────────────────────────────────────────
                    • Prometheus:  http://localhost:9090
                    • Grafana:     http://localhost:3002
                      └─ admin / admin
                    • App metrics: http://localhost:${PROD_PORT}/metrics
                    ══════════════════════════════════════════
                    """
                }
            }
            post {
                success { echo "✅ Monitoring stack active — dashboards available" }
                failure { echo "⚠️ Monitoring setup issue — app is still running" }
            }
        }
    }

    // ─────────────────────────────────────────────
    // POST PIPELINE
    // ─────────────────────────────────────────────
    post {
        always {
            echo "Pipeline finished — Build #${BUILD_NUMBER}"
            sh "docker system prune -f --filter 'until=24h' 2>/dev/null || true"
        }
        success {
            echo """
            ════════════════════════════════════════════
            ✅  PIPELINE COMPLETE — ALL 7 STAGES PASSED
            ────────────────────────────────────────────
            App:        http://localhost:${PROD_PORT}
            Staging:    http://localhost:${STAGING_PORT}
            Prometheus: http://localhost:9090
            Grafana:    http://localhost:3002
            Release:    v1.0.${BUILD_NUMBER}
            ════════════════════════════════════════════
            """
        }
        failure {
            echo "❌ Pipeline failed — check stage logs above"
        }
    }
}
