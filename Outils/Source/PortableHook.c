#include <windows.h>
#include <objbase.h>
#include <shlobj.h>
#include <wchar.h>
#include <string.h>

/* FOLDERID_RoamingAppData {3EB685DB-65F9-4CF6-A03A-E3EF65729F3D} */
static const GUID GUID_RoamingAppData =
    { 0x3eb685db, 0x65f9, 0x4cf6, { 0xa0, 0x3a, 0xe3, 0xef, 0x65, 0x72, 0x9f, 0x3d } };

typedef HRESULT (WINAPI *PFN_SHGetKnownFolderPath)(const GUID *, DWORD, HANDLE, PWSTR *);
typedef HRESULT (WINAPI *PFN_SHGetFolderPathW)(HWND, int, HANDLE, DWORD, LPWSTR);

static PFN_SHGetKnownFolderPath Real_SHGetKnownFolderPath = NULL;
static PFN_SHGetFolderPathW Real_SHGetFolderPathW = NULL;
static WCHAR g_roaming[2048];
static BOOL g_haveRoaming = FALSE;
static BOOL g_spotifyPatched = FALSE;

#ifdef HOOK_DEBUG
static void LogMsg(const WCHAR *msg)
{
    WCHAR path[2048];
    WCHAR root[1500];
    DWORD n = GetEnvironmentVariableW(L"SPOTIFY_PORTABLE_ROOT", root, 1500);
    if (n == 0 || n >= 1400) return;
    size_t rl = wcslen(root);
    static const WCHAR suffix[] = L"\\Data\\hook-debug.log";
    memcpy(path, root, rl * sizeof(WCHAR));
    memcpy(path + rl, suffix, sizeof(suffix));
    HANDLE h = CreateFileW(path, FILE_APPEND_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (h != INVALID_HANDLE_VALUE) {
        DWORD w = 0;
        WriteFile(h, msg, (DWORD)(wcslen(msg) * sizeof(WCHAR)), &w, NULL);
        WriteFile(h, L"\r\n", 4, &w, NULL);
        CloseHandle(h);
    }
}
#define LOG(x) LogMsg(x)
#else
#define LOG(x) ((void)0)
#endif

static void ResolveOriginals(void)
{
    if (!Real_SHGetKnownFolderPath || !Real_SHGetFolderPathW) {
        HMODULE sh = GetModuleHandleA("shell32.dll");
        if (!sh) sh = LoadLibraryA("shell32.dll");
        if (sh) {
            if (!Real_SHGetKnownFolderPath)
                Real_SHGetKnownFolderPath = (PFN_SHGetKnownFolderPath)GetProcAddress(sh, "SHGetKnownFolderPath");
            if (!Real_SHGetFolderPathW)
                Real_SHGetFolderPathW = (PFN_SHGetFolderPathW)GetProcAddress(sh, "SHGetFolderPathW");
        }
    }
}

static HRESULT WINAPI Hook_SHGetKnownFolderPath(const GUID *rfid, DWORD dwFlags, HANDLE hToken, PWSTR *ppszPath)
{
    if (ppszPath == NULL) return E_INVALIDARG;
    if (g_haveRoaming && rfid != NULL && IsEqualGUID(rfid, &GUID_RoamingAppData)) {
        size_t len = wcslen(g_roaming);
        PWSTR p = (PWSTR)CoTaskMemAlloc((len + 1) * sizeof(WCHAR));
        if (!p) return E_OUTOFMEMORY;
        memcpy(p, g_roaming, (len + 1) * sizeof(WCHAR));
        *ppszPath = p;
        return S_OK;
    }
    ResolveOriginals();
    if (!Real_SHGetKnownFolderPath) return E_FAIL;
    return Real_SHGetKnownFolderPath(rfid, dwFlags, hToken, ppszPath);
}

static HRESULT WINAPI Hook_SHGetFolderPathW(HWND hwnd, int csidl, HANDLE hToken, DWORD dwFlags, LPWSTR pszPath)
{
    if (pszPath != NULL && g_haveRoaming && (csidl & 0xFF) == CSIDL_APPDATA) {
        size_t len = wcslen(g_roaming);
        if (len >= MAX_PATH) return E_FAIL;
        memcpy(pszPath, g_roaming, (len + 1) * sizeof(WCHAR));
        return S_OK;
    }
    ResolveOriginals();
    if (!Real_SHGetFolderPathW) return E_FAIL;
    return Real_SHGetFolderPathW(hwnd, csidl, hToken, dwFlags, pszPath);
}

/* --- Delay-load IAT patching for Spotify.dll (not CFG-instrumented) --- */
typedef struct _MY_DELAY_IMPORT_DESCRIPTOR {
    DWORD grAttrs;
    DWORD rvaDLLName;
    DWORD rvaHmod;
    DWORD rvaIAT;
    DWORD rvaINT;
    DWORD rvaBoundIAT;
    DWORD rvaUnloadIAT;
    DWORD dwTimeStamp;
} MY_DELAY_IMPORT_DESCRIPTOR;

static BOOL PatchDelayIAT(HMODULE mod, const char *dllName, const char *funcName, void *detour)
{
    if (!mod) return FALSE;
    unsigned char *base = (unsigned char *)mod;
    IMAGE_DOS_HEADER *dos = (IMAGE_DOS_HEADER *)base;
    if (dos->e_magic != IMAGE_DOS_SIGNATURE) return FALSE;
    IMAGE_NT_HEADERS64 *nt = (IMAGE_NT_HEADERS64 *)(base + dos->e_lfanew);
    if (nt->Signature != IMAGE_NT_SIGNATURE) return FALSE;

    DWORD rva = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_DELAY_IMPORT].VirtualAddress;
    DWORD size = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_DELAY_IMPORT].Size;
    if (!rva || !size) return FALSE;

    MY_DELAY_IMPORT_DESCRIPTOR *desc = (MY_DELAY_IMPORT_DESCRIPTOR *)(base + rva);
    for (; desc->rvaDLLName != 0; desc++) {
        BOOL byRva = (desc->grAttrs & 1) != 0;
        unsigned char *dllNamePtr = byRva ? (base + desc->rvaDLLName) : (unsigned char *)(ULONG_PTR)desc->rvaDLLName;
        if (_stricmp((const char *)dllNamePtr, dllName) != 0) continue;

        unsigned char *iatPtr = byRva ? (base + desc->rvaIAT) : (unsigned char *)(ULONG_PTR)desc->rvaIAT;
        unsigned char *intPtr = byRva ? (base + desc->rvaINT) : (unsigned char *)(ULONG_PTR)desc->rvaINT;
        if (!iatPtr || !intPtr) return FALSE;

        ULONG_PTR *iat = (ULONG_PTR *)iatPtr;
        ULONG_PTR *intTable = (ULONG_PTR *)intPtr;
        for (int i = 0; intTable[i] != 0; i++) {
            ULONG_PTR nameField = intTable[i];
            if (nameField & (ULONG_PTR)0x8000000000000000ULL) continue;
            unsigned char *namePtr = byRva ? (base + (DWORD)nameField) : (unsigned char *)nameField;
            IMAGE_IMPORT_BY_NAME *ibn = (IMAGE_IMPORT_BY_NAME *)namePtr;
            if (strcmp((const char *)ibn->Name, funcName) == 0) {
                DWORD oldProtect = 0;
                if (!VirtualProtect(&iat[i], sizeof(ULONG_PTR), PAGE_READWRITE, &oldProtect)) return FALSE;
                iat[i] = (ULONG_PTR)detour;
                VirtualProtect(&iat[i], sizeof(ULONG_PTR), oldProtect, &oldProtect);
                return TRUE;
            }
        }
    }
    return FALSE;
}

static void PatchSpotifyModule(HMODULE mod)
{
    if (g_spotifyPatched || !mod) return;
    g_spotifyPatched = TRUE;
    LOG(L"PatchSpotifyModule begin");
    BOOL a = PatchDelayIAT(mod, "SHELL32.dll", "SHGetKnownFolderPath", (void *)Hook_SHGetKnownFolderPath);
    LOG(a ? L"patched knownfolder" : L"knownfolder patch failed");
    BOOL b = PatchDelayIAT(mod, "SHELL32.dll", "SHGetFolderPathW", (void *)Hook_SHGetFolderPathW);
    LOG(b ? L"patched folderpath" : L"folderpath patch failed");
    (void)a; (void)b;
    LOG(L"Spotify.dll delay IAT patched");
}

/* --- Ldr DLL notification to catch Spotify.dll when it is delay-loaded --- */
typedef struct _MY_UNICODE_STRING {
    USHORT Length;
    USHORT MaximumLength;
    PWSTR Buffer;
} MY_UNICODE_STRING;

typedef struct _MY_LDR_DLL_NOTIFICATION_DATA {
    ULONG Flags;
    const MY_UNICODE_STRING *FullDllName;
    const MY_UNICODE_STRING *BaseDllName;
    PVOID DllBase;
    ULONG SizeOfImage;
} MY_LDR_DLL_NOTIFICATION_DATA;

typedef VOID (CALLBACK *PLDR_DLL_NOTIFICATION_FUNCTION)(ULONG, const MY_LDR_DLL_NOTIFICATION_DATA *, PVOID);
typedef LONG (NTAPI *PFN_LdrRegisterDllNotification)(ULONG, PLDR_DLL_NOTIFICATION_FUNCTION, PVOID, PVOID *);

static VOID CALLBACK DllNotification(ULONG reason, const MY_LDR_DLL_NOTIFICATION_DATA *data, PVOID context)
{
    (void)context;
    if (reason != 1 || !data || !data->BaseDllName || !data->BaseDllName->Buffer) return;
    const WCHAR *name = data->BaseDllName->Buffer;
    size_t len = data->BaseDllName->Length / sizeof(WCHAR);
    static const WCHAR target[] = L"Spotify.dll";
    if (len == 11 && _wcsnicmp(name, target, 11) == 0) {
        LOG(L"Spotify.dll loaded notification");
        PatchSpotifyModule((HMODULE)data->DllBase);
        LOG(L"notification handling done");
    }
}

BOOL WINAPI DllMain(HINSTANCE hinst, DWORD reason, LPVOID reserved)
{
    (void)reserved;
    if (reason == DLL_PROCESS_ATTACH) {
        DisableThreadLibraryCalls(hinst);
        LOG(L"DllMain attach (delay-IAT mode)");
        WCHAR root[1600];
        DWORD n = GetEnvironmentVariableW(L"SPOTIFY_PORTABLE_ROOT", root, 1600);
        if (n > 0 && n < 1500) {
            size_t rootLen = wcslen(root);
            while (rootLen > 0 && root[rootLen - 1] == L'\\') rootLen--;
            static const WCHAR suffix[] = L"\\Data\\Roaming";
            size_t suffixLen = (sizeof(suffix) / sizeof(WCHAR)) - 1;
            if (rootLen + suffixLen < 2048) {
                memcpy(g_roaming, root, rootLen * sizeof(WCHAR));
                memcpy(g_roaming + rootLen, suffix, (suffixLen + 1) * sizeof(WCHAR));
                CreateDirectoryW(g_roaming, NULL);
                g_haveRoaming = TRUE;
            }
        }
        ResolveOriginals();
        HMODULE sp = GetModuleHandleW(L"Spotify.dll");
        if (sp) {
            PatchSpotifyModule(sp);
        } else {
            HMODULE nt = GetModuleHandleW(L"ntdll.dll");
            if (nt) {
                PFN_LdrRegisterDllNotification reg = (PFN_LdrRegisterDllNotification)GetProcAddress(nt, "LdrRegisterDllNotification");
                if (reg) {
                    PVOID cookie = NULL;
                    LONG st = reg(0, DllNotification, NULL, &cookie);
                    LOG(st == 0 ? L"notification registered" : L"notification registration failed");
                }
            }
        }
    }
    return TRUE;
}
