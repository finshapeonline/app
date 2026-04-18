import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { Label } from "./ui/label";
import { toast } from "sonner";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const REPORT_REASONS = [
  { id: "harassment", label: "Harassment or bullying" },
  { id: "hate_speech", label: "Hate speech or discrimination" },
  { id: "inappropriate", label: "Inappropriate content" },
  { id: "spam", label: "Spam or advertising" },
  { id: "violence", label: "Threats or violence" },
  { id: "other", label: "Other" },
];

export default function ReportDialog({ open, onOpenChange, roomId }) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!reason) {
      toast.error("Please select a reason");
      return;
    }

    setIsSubmitting(true);
    try {
      await axios.post(`${API}/report`, {
        reported_session_id: roomId || "unknown",
        reason: reason,
        details: details.trim() || null,
        room_id: roomId
      }, { withCredentials: true });
      
      toast.success("Report submitted. Thank you for helping keep SideSpeak safe.");
      onOpenChange(false);
      setReason("");
      setDetails("");
    } catch (error) {
      console.error("Failed to submit report:", error);
      toast.error("Failed to submit report. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass border-white/10 bg-zinc-900/95 text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl font-medium">Report User</DialogTitle>
          <DialogDescription className="text-zinc-400">
            Help us maintain a respectful environment. Your report is anonymous.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          <Label className="text-sm text-zinc-300 mb-3 block">
            Reason for reporting
          </Label>
          <RadioGroup
            value={reason}
            onValueChange={setReason}
            className="space-y-3"
          >
            {REPORT_REASONS.map((r) => (
              <div key={r.id} className="flex items-center space-x-3">
                <RadioGroupItem
                  value={r.id}
                  id={r.id}
                  data-testid={`report-reason-${r.id}`}
                  className="border-zinc-600 text-white"
                />
                <Label
                  htmlFor={r.id}
                  className="text-sm text-zinc-300 cursor-pointer"
                >
                  {r.label}
                </Label>
              </div>
            ))}
          </RadioGroup>

          <div className="mt-6">
            <Label htmlFor="details" className="text-sm text-zinc-300 mb-2 block">
              Additional details (optional)
            </Label>
            <Textarea
              id="details"
              data-testid="report-details"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Provide any additional context..."
              className="bg-white/5 border-white/10 text-white placeholder:text-zinc-500 resize-none"
              rows={3}
            />
          </div>
        </div>

        <DialogFooter className="gap-3">
          <Button
            data-testid="cancel-report-btn"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="border-white/10 bg-transparent text-white hover:bg-white/10"
          >
            Cancel
          </Button>
          <Button
            data-testid="submit-report-btn"
            onClick={handleSubmit}
            disabled={!reason || isSubmitting}
            className="bg-[#FF453A] text-white hover:bg-[#FF453A]/80"
          >
            {isSubmitting ? "Submitting..." : "Submit Report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
