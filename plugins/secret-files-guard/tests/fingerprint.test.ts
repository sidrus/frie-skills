import { describe, expect, test } from 'claude-code/testing'
import { arrange, buildBash, buildRead, decide } from './support'

describe('fingerprint', () => {
  test('denies the call when its output holds a value from a .env file in the project', async ($, on) => {
    arrange(on, {
      disk: new Map([['/repo/.env', 'API_TOKEN=tok_8f3k2Lq9xZ\n']]),
      output: './.env:1:API_TOKEN=tok_8f3k2Lq9xZ',
    })

    expect(await decide($, buildBash('grep -r TOKEN .'))).toBe('deny')
  })

  test('allows the call when its output shares only a plain word with a .env file', async ($, on) => {
    arrange(on, {
      disk: new Map([['/repo/.env', 'ASPNETCORE_ENVIRONMENT=Development\nDEBUG=true\n']]),
      output: 'Hosting environment: Development',
    })

    expect(await decide($, buildBash('dotnet run'))).toBe('allow')
  })

  test('allows the call when the shared value holds no digit', async ($, on) => {
    arrange(on, {
      disk: new Map([['/home/u/.kube/config', 'current-context: docker-desktop\n']]),
      output: 'Switched to context "docker-desktop".',
    })

    expect(await decide($, buildBash('kubectl config use-context docker-desktop'))).toBe('allow')
  })

  test('allows the call when the shared value is a URL with only a scheme, host, and port', async ($, on) => {
    arrange(on, {
      disk: new Map([['/repo/.env', 'API_URL=http://localhost:3000\n']]),
      output: 'Now listening on: http://localhost:3000',
    })

    expect(await decide($, buildBash('dotnet run'))).toBe('allow')
  })

  test('allows the call when the shared value is a host and a port', async ($, on) => {
    arrange(on, {
      disk: new Map([['/repo/.env', 'ConnectionStrings__Db=Server=sqlserver2022,1433;Database=App\n']]),
      output: 'Connecting to sqlserver2022,1433',
    })

    expect(await decide($, buildBash('dotnet run'))).toBe('allow')
  })

  test('allows the call when the shared value also sits in the .env.example beside the .env file', async ($, on) => {
    arrange(on, {
      disk: new Map([
        ['/repo/.env', 'API_URL=https://api.example.com/v2\nAPI_TOKEN=tok_8f3k2Lq9xZ\n'],
        ['/repo/.env.example', 'API_URL=https://api.example.com/v2\nAPI_TOKEN=\n'],
      ]),
      output: 'API_URL=https://api.example.com/v2\nAPI_TOKEN=\n',
    })

    expect(await decide($, buildRead('/repo/.env.example'))).toBe('allow')
  })

  test('denies the call when its output holds a value the .env.example beside the .env file lacks', async ($, on) => {
    arrange(on, {
      disk: new Map([
        ['/repo/.env', 'API_URL=https://api.example.com/v2\nAPI_TOKEN=tok_8f3k2Lq9xZ\n'],
        ['/repo/.env.example', 'API_URL=https://api.example.com/v2\nAPI_TOKEN=\n'],
      ]),
      output: 'tok_8f3k2Lq9xZ',
    })

    expect(await decide($, buildBash('python3 dump.py'))).toBe('deny')
  })

  test('denies the call when its output holds a value from a nested appsettings.Local.json', async ($, on) => {
    arrange(on, {
      disk: new Map([['/repo/src/Api/appsettings.Local.json', '{\n  "Smtp": {\n    "Password": "p4ss-W0rd-smtp"\n  }\n}\n']]),
      output: 'Password: p4ss-W0rd-smtp',
    })

    expect(await decide($, buildBash('python3 dump.py'))).toBe('deny')
  })

  test('denies the call when its output holds a value from a secrets file with Windows line endings', async ($, on) => {
    arrange(on, {
      disk: new Map([['/repo/config/secrets.yaml', 'smtp:\r\n  password: "p4ss-W0rd-smtp"\r\n']]),
      output: 'p4ss-W0rd-smtp',
    })

    expect(await decide($, buildBash('python3 dump.py'))).toBe('deny')
  })

  test('denies the call when its output holds a value from a single-line JSON credentials file', async ($, on) => {
    arrange(on, {
      disk: new Map([['/home/u/.claude/.credentials.json', '{"claudeAiOauth":{"accessToken":"sk-ant-oat01-Zq9xL2k3f8"}}']]),
      output: 'sk-ant-oat01-Zq9xL2k3f8',
    })

    expect(await decide($, buildBash('python3 dump.py'))).toBe('deny')
  })

  test('allows the call when the matching secrets file sits under node_modules', async ($, on) => {
    arrange(on, {
      disk: new Map([['/repo/node_modules/pkg/.env', 'TOKEN=tok_8f3k2Lq9xZ\n']]),
      output: 'tok_8f3k2Lq9xZ',
    })

    expect(await decide($, buildBash('npm test'))).toBe('allow')
  })

  test('denies the call when the matching secrets file sits three folders down', async ($, on) => {
    arrange(on, {
      disk: new Map([['/repo/a/b/c/.env', 'TOKEN=tok_8f3k2Lq9xZ\n']]),
      output: 'tok_8f3k2Lq9xZ',
    })

    expect(await decide($, buildBash('npm test'))).toBe('deny')
  })

  test('allows the call when the matching secrets file sits four folders down', async ($, on) => {
    arrange(on, {
      disk: new Map([['/repo/a/b/c/d/.env', 'TOKEN=tok_8f3k2Lq9xZ\n']]),
      output: 'tok_8f3k2Lq9xZ',
    })

    expect(await decide($, buildBash('npm test'))).toBe('allow')
  })

  test('denies the call when its output holds one part of a connection string from a .env file', async ($, on) => {
    arrange(on, {
      disk: new Map([['/repo/.env', 'ConnectionStrings__Db=Server=db;User Id=sa;Password=Hunter2-xyz9\n']]),
      output: 'Password=Hunter2-xyz9',
    })

    expect(await decide($, buildBash('docker compose config'))).toBe('deny')
  })

  test('denies the call when its output holds a line of a private key in the project', async ($, on) => {
    arrange(on, {
      disk: new Map([['/repo/certs/tls.key', '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASC\n-----END PRIVATE KEY-----\n']]),
      output: 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASC',
    })

    expect(await decide($, buildBash('python3 dump.py'))).toBe('deny')
  })

  test('denies the call when its output holds a value from the home AWS credentials', async ($, on) => {
    arrange(on, {
      disk: new Map([['/home/u/.aws/credentials', '[default]\naws_secret_access_key = wJalrXUtnFEMI/K7MDENG\n']]),
      output: 'wJalrXUtnFEMI/K7MDENG',
    })

    expect(await decide($, buildBash('python3 dump.py'))).toBe('deny')
  })

  test('denies the call when its output holds a home credential and only USERPROFILE is set', async ($, on) => {
    arrange(on, {
      disk: new Map([['/Users/u/.aws/credentials', '[default]\naws_secret_access_key = wJalrXUtnFEMI/K7MDENG\n']]),
      environment: { USERPROFILE: 'C:\\Users\\u' },
      output: 'wJalrXUtnFEMI/K7MDENG',
    })

    expect(await decide($, buildBash('python3 dump.py'))).toBe('deny')
  })

  test('denies the call when its output holds a value from a Windows UserSecrets folder', async ($, on) => {
    arrange(on, {
      disk: new Map([['/Users/u/AppData/Roaming/Microsoft/UserSecrets/app-1/secrets.json', '{"Smtp:Password":"p4ss-W0rd-smtp"}']]),
      environment: { USERPROFILE: 'C:\\Users\\u' },
      output: 'p4ss-W0rd-smtp',
    })

    expect(await decide($, buildBash('python3 dump.py'))).toBe('deny')
  })
})
