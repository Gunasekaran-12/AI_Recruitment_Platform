export const formatDate = (dateString: string | Date, format: "short" | "medium" | "long" = "medium"): string => {
  const date = new Date(dateString);
  
  if (isNaN(date.getTime())) {
    return "Invalid Date";
  }

  const options: Intl.DateTimeFormatOptions = {};

  switch (format) {
    case "short":
      options.month = "numeric";
      options.day = "numeric";
      options.year = "2-digit";
      break;
    case "medium":
      options.month = "short";
      options.day = "numeric";
      options.year = "numeric";
      break;
    case "long":
      options.month = "long";
      options.day = "numeric";
      options.year = "numeric";
      options.weekday = "long";
      break;
  }

  return new Intl.DateTimeFormat("en-US", options).format(date);
};

export const timeAgo = (dateString: string | Date): string => {
  const date = new Date(dateString);
  const now = new Date();
  
  if (isNaN(date.getTime())) {
    return "Invalid Date";
  }

  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  
  let interval = seconds / 31536000;
  if (interval > 1) return Math.floor(interval) + " years ago";
  
  interval = seconds / 2592000;
  if (interval > 1) return Math.floor(interval) + " months ago";
  
  interval = seconds / 86400;
  if (interval > 1) return Math.floor(interval) + " days ago";
  
  interval = seconds / 3600;
  if (interval > 1) return Math.floor(interval) + " hours ago";
  
  interval = seconds / 60;
  if (interval > 1) return Math.floor(interval) + " minutes ago";
  
  return Math.floor(seconds) + " seconds ago";
};
