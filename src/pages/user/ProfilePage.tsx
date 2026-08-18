import { useEffect, useMemo, useState, type FormEvent } from "react";

import {
  getMyProfile,
  updateMyProfile,
} from "../../features/profile/profile-api";
import type { MyProfile, ProfileGender } from "../../features/profile/types";
import { SelfPasswordForm } from "../../features/security/SelfPasswordForm";

function genderLabel(gender: ProfileGender | null): string {
  if (gender === "MALE") return "Nam";
  if (gender === "FEMALE") return "Nữ";
  return "Chưa cập nhật";
}

export function ProfilePage() {
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState<ProfileGender>("MALE");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [maxWeek, setMaxWeek] = useState(7);
  const [maxDay, setMaxDay] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    getMyProfile()
      .then((data) => {
        if (!mounted) return;

        setProfile(data);
        setFullName(data.full_name ?? "");
        setGender(data.gender ?? "MALE");
        setPhoneNumber(data.phone_number ?? "");
        setMaxWeek(data.max_shifts_per_week);
        setMaxDay(data.max_shifts_per_day);
      })
      .catch((error) => {
        if (!mounted) return;
        setErrorMessage(
          error instanceof Error ? error.message : "Không thể tải hồ sơ.",
        );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const dirty = useMemo(() => {
    if (!profile) return false;

    return (
      fullName.trim() !== (profile.full_name ?? "") ||
      gender !== (profile.gender ?? "MALE") ||
      phoneNumber.trim() !== (profile.phone_number ?? "") ||
      maxWeek !== profile.max_shifts_per_week ||
      maxDay !== profile.max_shifts_per_day
    );
  }, [fullName, gender, maxDay, maxWeek, phoneNumber, profile]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profile) return;

    if (!fullName.trim()) {
      setErrorMessage("Họ tên không được để trống.");
      return;
    }

    if (fullName.trim().length > 120) {
      setErrorMessage("Họ tên không được vượt quá 120 ký tự.");
      return;
    }

    if (!Number.isInteger(maxWeek) || maxWeek < 1) {
      setErrorMessage("Số ca tối đa mỗi tuần phải từ 1 trở lên.");
      return;
    }

    if (!Number.isInteger(maxDay) || maxDay < 1) {
      setErrorMessage("Số ca tối đa mỗi ngày phải từ 1 trở lên.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await updateMyProfile({
        full_name: fullName,
        gender,
        phone_number: phoneNumber,
        max_shifts_per_week: maxWeek,
        max_shifts_per_day: maxDay,
      });

      setProfile(updated);
      setFullName(updated.full_name ?? "");
      setGender(updated.gender ?? "MALE");
      setPhoneNumber(updated.phone_number ?? "");
      setMaxWeek(updated.max_shifts_per_week);
      setMaxDay(updated.max_shifts_per_day);
      setSuccessMessage("Đã cập nhật hồ sơ cá nhân.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể cập nhật hồ sơ.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page profile-page">
      <div className="page-header">
        <div>
          <p className="page-kicker">Tài khoản</p>
          <h1>Hồ sơ cá nhân</h1>
          <p>
            Cập nhật thông tin liên hệ và giới hạn ca để hệ thống xếp lịch phù
            hợp với khả năng làm việc của bạn.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="page-alert error" role="alert">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="page-alert success" role="status">
          {successMessage}
        </div>
      )}

      {loading || !profile ? (
        <section className="content-card">
          <div className="loading-copy">
            <h2>Đang tải hồ sơ</h2>
            <div className="loading-bar" />
          </div>
        </section>
      ) : (
        <>
          <div className="profile-shell">
            <section className="profile-summary-card">
              <div className="profile-avatar-large">
                {(
                  profile.full_name?.trim()?.[0] ??
                  profile.email[0] ??
                  "U"
                ).toUpperCase()}
              </div>

              <div className="profile-summary-main">
                <h2>{profile.full_name?.trim() || "Nhân viên"}</h2>
                <span>{profile.email}</span>
              </div>

              <div className="profile-summary-grid">
                <div>
                  <span>Giới tính</span>
                  <strong>{genderLabel(profile.gender)}</strong>
                </div>
                <div>
                  <span>Số điện thoại</span>
                  <strong>{profile.phone_number || "Chưa cập nhật"}</strong>
                </div>
                <div>
                  <span>Giới hạn tuần</span>
                  <strong>{profile.max_shifts_per_week} ca</strong>
                </div>
                <div>
                  <span>Giới hạn ngày</span>
                  <strong>{profile.max_shifts_per_day} ca</strong>
                </div>
              </div>
            </section>

            <section className="profile-form-card">
              <div className="profile-form-header">
                <h2>Thông tin có thể chỉnh sửa</h2>
                <p>
                  Giới hạn ca được dùng khi hệ thống tự xếp lịch hoặc Admin phân
                  ca. Việc giảm giới hạn không tự xóa các ca đã được phân trước
                  đó.
                </p>
              </div>

              <form className="profile-form-grid" onSubmit={handleSubmit}>
                <div className="field field-span-2">
                  <label htmlFor="profile-full-name">Họ tên</label>
                  <input
                    id="profile-full-name"
                    type="text"
                    autoComplete="name"
                    maxLength={120}
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="Nhập họ và tên"
                    disabled={submitting}
                    required
                  />
                </div>

                <div className="field field-span-2">
                  <label>Email</label>
                  <div className="profile-readonly">{profile.email}</div>
                </div>

                <div className="field">
                  <label htmlFor="profile-gender">Giới tính</label>
                  <select
                    id="profile-gender"
                    value={gender}
                    onChange={(event) =>
                      setGender(event.target.value as ProfileGender)
                    }
                    disabled={submitting}
                  >
                    <option value="MALE">Nam</option>
                    <option value="FEMALE">Nữ</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="profile-phone">Số điện thoại</label>
                  <input
                    id="profile-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phoneNumber}
                    onChange={(event) => setPhoneNumber(event.target.value)}
                    placeholder="Ví dụ: 0912345678"
                    disabled={submitting}
                  />
                  <span className="profile-field-help">
                    Dùng số điện thoại Zalo của bạn. Chấp nhận dạng 0xxxxxxxxx,
                    84xxxxxxxxx hoặc +84xxxxxxxxx.
                  </span>
                </div>

                <div className="field">
                  <label htmlFor="profile-week-limit">
                    Số ca tối đa / tuần
                  </label>
                  <input
                    id="profile-week-limit"
                    type="number"
                    min={1}
                    step={1}
                    value={maxWeek}
                    onChange={(event) => setMaxWeek(Number(event.target.value))}
                    disabled={submitting}
                    required
                  />
                  <span className="profile-field-help">
                    Tài khoản mới mặc định 7 ca/tuần.
                  </span>
                </div>

                <div className="field">
                  <label htmlFor="profile-day-limit">Số ca tối đa / ngày</label>
                  <input
                    id="profile-day-limit"
                    type="number"
                    min={1}
                    step={1}
                    value={maxDay}
                    onChange={(event) => setMaxDay(Number(event.target.value))}
                    disabled={submitting}
                    required
                  />
                </div>

                <div className="profile-form-actions">
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={submitting || !dirty}
                  >
                    {submitting ? "Đang lưu..." : "Lưu hồ sơ"}
                  </button>
                </div>
              </form>
            </section>
          </div>

          <SelfPasswordForm
            title="Đổi mật khẩu cá nhân"
            description="Bạn có thể tự đổi mật khẩu đăng nhập. Mật khẩu hiện tại không thể xem lại và không được lưu trong bảng dữ liệu ứng dụng."
          />
        </>
      )}
    </div>
  );
}
