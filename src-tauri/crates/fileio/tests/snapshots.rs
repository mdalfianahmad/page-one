//! Snapshot folder operations (folder name per CONTRACTS.md section 5, used by US-076).
mod common;
use common::*;

#[test]
fn snapshots_live_in_a_per_script_folder_named_by_file_name_and_path_hash() {
    let d = dir("snap");
    let p = d.join("late.fountain");
    std::fs::write(&p, "X\n").unwrap();
    let path = fileio::grant_script(&s(&p)).unwrap();

    assert_eq!(fileio::snapshot_list(&path).unwrap(), vec![]);
    for seq in [3, 1, 12] {
        let e = fileio::snapshot_write(&path, seq, &format!("S{seq}")).unwrap();
        assert_eq!(e.name, format!("late.{seq:06}.fountain"));
    }
    let list = fileio::snapshot_list(&path).unwrap();
    assert_eq!(list.iter().map(|e| e.seq).collect::<Vec<_>>(), vec![1, 3, 12]);

    let folder = root().join("app").join("snapshots").join(format!("late.fountain-{}", &fileio::sha256_hex(path.as_bytes())[..8]));
    assert_eq!(std::fs::read_to_string(folder.join("late.000003.fountain")).unwrap(), "S3");
    fileio::snapshot_remove(&path, 3).unwrap();
    fileio::snapshot_remove(&path, 99).unwrap();
    assert_eq!(fileio::snapshot_list(&path).unwrap().iter().map(|e| e.seq).collect::<Vec<_>>(), vec![1, 12]);
    assert_eq!(std::fs::read_to_string(&p).unwrap(), "X\n", "the script itself is untouched");
}

#[test]
fn sha256_matches_known_vectors() {
    assert_eq!(fileio::sha256_hex(b""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    assert_eq!(fileio::sha256_hex(b"abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    let long = vec![b'a'; 1_000];
    assert_eq!(&fileio::sha256_hex(&long)[..16], "41edece42d63e8d9");
}

#[test]
fn appdata_rename_replaces_and_missing_is_a_no_op() {
    root();
    use fileio::AppDataArea::Log;
    fileio::appdata_write(Log, "a.log", "A").unwrap();
    fileio::appdata_write(Log, "b.log", "B").unwrap();
    fileio::appdata_rename(Log, "a.log", "b.log").unwrap();
    assert_eq!(fileio::appdata_read(Log, "b.log").unwrap().as_deref(), Some("A"));
    assert_eq!(fileio::appdata_read(Log, "a.log").unwrap(), None);
    fileio::appdata_rename(Log, "missing.log", "b.log").unwrap();
    fileio::appdata_remove(Log, "missing.log").unwrap();
    assert_eq!(fileio::appdata_size(Log, "missing.log").unwrap(), 0);
    fileio::appdata_remove(Log, "b.log").unwrap();
    assert_eq!(fileio::appdata_read(Log, "b.log").unwrap(), None);
}
