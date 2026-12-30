//! Grupo com um processo e tudo o que ele iniciar, para saber se algo ainda roda. Procurar filhos
//! pelo pid do pai perderia o que continua depois que um processo intermediário termina.

#[cfg(windows)]
mod imp {
    use std::ffi::c_void;
    use std::os::windows::io::{AsRawHandle, BorrowedHandle, FromRawHandle, OwnedHandle, RawHandle};

    #[repr(C)]
    #[derive(Default)]
    struct BasicAccounting {
        total_user_time: i64,
        total_kernel_time: i64,
        period_user_time: i64,
        period_kernel_time: i64,
        page_faults: u32,
        total_processes: u32,
        active_processes: u32,
        terminated_processes: u32,
    }

    const BASIC_ACCOUNTING_INFORMATION: i32 = 1;

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateJobObjectW(attributes: *const c_void, name: *const u16) -> RawHandle;
        fn AssignProcessToJobObject(job: RawHandle, process: RawHandle) -> i32;
        fn QueryInformationJobObject(
            job: RawHandle,
            class: i32,
            info: *mut BasicAccounting,
            size: u32,
            returned: *mut u32,
        ) -> i32;
    }

    pub struct ProcessGroup(OwnedHandle);

    impl ProcessGroup {
        /// Põe o processo em um Job Object sem limites: soltar o grupo não encerra ninguém.
        pub fn around(process: BorrowedHandle<'_>) -> Option<Self> {
            // SAFETY: o job recém-criado passa a pertencer ao `OwnedHandle`, que o fecha uma vez.
            unsafe {
                let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
                if job.is_null() {
                    return None;
                }
                let group = ProcessGroup(OwnedHandle::from_raw_handle(job));
                (AssignProcessToJobObject(job, process.as_raw_handle()) != 0).then_some(group)
            }
        }

        /// Se há processos vivos além do primeiro. `None` quando o sistema não informa.
        pub fn has_others(&self) -> Option<bool> {
            let mut info = BasicAccounting::default();
            // SAFETY: `info` tem o layout de JOBOBJECT_BASIC_ACCOUNTING_INFORMATION e o tamanho informado.
            let ok = unsafe {
                QueryInformationJobObject(
                    self.0.as_raw_handle(),
                    BASIC_ACCOUNTING_INFORMATION,
                    &mut info,
                    std::mem::size_of::<BasicAccounting>() as u32,
                    std::ptr::null_mut(),
                )
            };
            (ok != 0).then_some(info.active_processes > 1)
        }
    }
}

#[cfg(not(windows))]
mod imp {
    pub struct ProcessGroup;

    impl ProcessGroup {
        pub fn has_others(&self) -> Option<bool> {
            None
        }
    }
}

pub use imp::ProcessGroup;
